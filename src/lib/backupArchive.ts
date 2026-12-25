import type { Product } from '@/types';
import { normalizeStock } from '@/lib/utils';
import { repairBackupValue } from '@/lib/backupCodec';
import { createZip, isZipArchive, readZip, type ZipEntry } from '@/lib/backupZip';
import {
  blobToDataUrl,
  getImageBlob,
  isLocalImageRef,
  localizeProductImages,
  saveImageBlob,
} from '@/lib/imageStore';

/**
 * Backup archive layout (`.zip`, stored entries):
 *   backup.json         product array; image fields hold `images/<file>` paths
 *   images/img_0001.jpg raw image bytes (no base64 overhead)
 *
 * Legacy `.json` backups (inline data URLs) are still accepted on import.
 */

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8');

const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
  'image/avif': 'avif',
};

const MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  avif: 'image/avif',
};

const extForBlob = (blob: Blob) => {
  const type = blob.type.toLowerCase();
  if (!type) return 'jpg';
  return EXT_BY_MIME[type] ?? 'bin';
};

const mimeForName = (name: string) => {
  const dot = name.lastIndexOf('.');
  const ext = dot >= 0 ? name.slice(dot + 1).toLowerCase() : '';
  return MIME_BY_EXT[ext] ?? 'application/octet-stream';
};

/** Packs products + images into a compact zip backup (no base64 inflation). */
export const buildBackupArchive = async (products: Product[]): Promise<Uint8Array> => {
  const entries: ZipEntry[] = [];
  let imageIndex = 0;

  const packImage = async (value: string | null | undefined) => {
    if (typeof value !== 'string' || !value) return value;
    const blob = await getImageBlob(value);
    // Remote URLs (or unreadable blobs) stay as-is in the metadata.
    if (!blob) return value;
    imageIndex += 1;
    const name = `images/img_${String(imageIndex).padStart(4, '0')}.${extForBlob(blob)}`;
    entries.push({ name, data: new Uint8Array(await blob.arrayBuffer()) });
    return name;
  };

  const metadata: Product[] = [];
  for (const product of products) {
    const cover = await packImage(product.cover_url);
    const cover2 = product.cover_url_2 ? await packImage(product.cover_url_2) : product.cover_url_2;
    const copy: Product = { ...product, cover_url: cover ?? '', cover_url_2: cover2 ?? null };
    // Thumbnails are device-local derivatives; drop them so backups stay small
    // and the receiving device regenerates them.
    delete copy.thumb_url;
    delete copy.thumb_url_2;
    metadata.push(copy);
  }

  const jsonBytes = encoder.encode(JSON.stringify(repairBackupValue(metadata), null, 2));
  entries.unshift({ name: 'backup.json', data: jsonBytes });
  return createZip(entries);
};

export const isZipBackup = (bytes: Uint8Array) => isZipArchive(bytes);

/** Parses a legacy JSON backup (array with inline data URLs). */
export const parseLegacyBackup = (jsonContent: string): Product[] => {
  const parsed = JSON.parse(jsonContent);
  const json = repairBackupValue(parsed);
  if (!Array.isArray(json)) {
    throw new Error('文件格式错误：必须是商品数组');
  }
  return json as Product[];
};

/** Parses a zip backup into metadata + image entries. */
export const parseZipBackup = (bytes: Uint8Array) => {
  const entries = readZip(bytes);
  const jsonEntry = entries.find((entry) => entry.name === 'backup.json');
  if (!jsonEntry) throw new Error('备份文件缺少 backup.json');
  const products = parseLegacyBackup(decoder.decode(jsonEntry.data));
  const images = new Map<string, { bytes: Uint8Array; mime: string }>();
  for (const entry of entries) {
    if (entry.name.startsWith('images/')) {
      images.set(entry.name, { bytes: entry.data, mime: mimeForName(entry.name) });
    }
  }
  return { products, images };
};

/** Normalizes imported products and stores their images as blobs. */
export const restoreBackupProducts = async (
  products: Product[],
  images?: Map<string, { bytes: Uint8Array; mime: string }>,
): Promise<Product[]> => {
  if (!images) {
    const normalized = products.map((item) => ({ ...item, stock: normalizeStock(item?.stock) }));
    return Promise.all(normalized.map((item) => localizeProductImages(item)));
  }

  const restoreImage = async (value: string | null | undefined) => {
    if (typeof value !== 'string') return value ?? '';
    if (isLocalImageRef(value)) return '';
    const entry = images.get(value);
    if (!entry) return value;
    const blob = new Blob([entry.bytes], { type: entry.mime });
    try {
      return await saveImageBlob(blob);
    } catch (error) {
      console.warn('Failed to store imported image as blob, keeping inline:', error);
      return blobToDataUrl(blob);
    }
  };

  return Promise.all(
    products.map(async (item) => {
      const cover = await restoreImage(item.cover_url);
      const cover2 = item.cover_url_2 ? await restoreImage(item.cover_url_2) : item.cover_url_2;
      return {
        ...item,
        cover_url: cover,
        cover_url_2: cover2 ?? null,
        thumb_url: null,
        thumb_url_2: null,
        stock: normalizeStock(item?.stock),
      };
    }),
  );
};
