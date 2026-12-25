import type { Product } from '@/types';

/**
 * Product images live in IndexedDB as Blobs so that localStorage only keeps a
 * tiny product record with an opaque reference such as `localimg:<id>`.
 * Older data (base64 `data:` URLs stored inline in products) is migrated by
 * `migrateProductImages` and still renders directly if migration ever fails.
 */

const DB_NAME = 'wahaha-images';
const DB_VERSION = 1;
const STORE_NAME = 'blobs';
const REF_PREFIX = 'localimg:';

export const isLocalImageRef = (src: string | null | undefined): boolean =>
  typeof src === 'string' && src.startsWith(REF_PREFIX);

let dbPromise: Promise<IDBDatabase> | null = null;

const openDb = () => {
  if (!dbPromise) {
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB is unavailable'));
        return;
      }
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('Failed to open image database'));
      request.onblocked = () => reject(new Error('Image database is blocked'));
    });
  }
  return dbPromise;
};

const withStore = async <T,>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> => {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, mode);
    const request = run(tx.objectStore(STORE_NAME));
    let result!: T;
    request.onsuccess = () => {
      result = request.result;
    };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error ?? new Error('Image database request failed'));
    tx.onabort = () => reject(tx.error ?? new Error('Image database transaction aborted'));
  });
};

const newImageId = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
};

const dataUrlToBlob = (dataUrl: string) => {
  const comma = dataUrl.indexOf(',');
  if (!dataUrl.startsWith('data:') || comma < 0) {
    throw new Error('Not a data URL');
  }
  const header = dataUrl.slice(5, comma);
  const body = dataUrl.slice(comma + 1);
  const isBase64 = /;base64/i.test(header);
  const mime = header.split(';')[0] || 'application/octet-stream';

  if (isBase64) {
    const binary = atob(body);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  }

  return new Blob([decodeURIComponent(body)], { type: mime });
};

export const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read image'));
    reader.readAsDataURL(blob);
  });

// Object URLs handed out to <img> elements, keyed by ref, for the app lifetime.
const urlCache = new Map<string, string>();
const pendingUrls = new Map<string, Promise<string>>();

export const getCachedImageUrl = (ref: string) => urlCache.get(ref) ?? null;

/** Stores a blob and returns its `localimg:` reference. */
export const saveImageBlob = async (blob: Blob): Promise<string> => {
  const ref = `${REF_PREFIX}${newImageId()}`;
  await withStore('readwrite', (store) => store.put(blob, ref));
  return ref;
};

/** Stores a data URL as a blob and returns its `localimg:` reference. */
export const saveImage = async (dataUrl: string): Promise<string> =>
  saveImageBlob(dataUrlToBlob(dataUrl));

/** Creates a downscaled JPEG thumbnail blob for grid / quick-view rendering. */
export const createThumbnailBlob = async (
  source: Blob,
  maxSide = 480,
  quality = 0.7,
): Promise<Blob | null> => {
  if (typeof document === 'undefined') return null;
  let objectUrl: string | null = null;
  try {
    let width = 0;
    let height = 0;
    let drawable: CanvasImageSource | null = null;
    let release: () => void = () => {};

    if (typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(source);
        width = bitmap.width;
        height = bitmap.height;
        drawable = bitmap;
        release = () => bitmap.close();
      } catch {
        drawable = null;
      }
    }

    if (!drawable) {
      objectUrl = URL.createObjectURL(source);
      const image = new Image();
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error('Failed to decode image'));
        image.src = objectUrl!;
      });
      width = image.naturalWidth;
      height = image.naturalHeight;
      drawable = image;
    }

    if (!drawable || width <= 0 || height <= 0) return null;
    const ratio = Math.min(1, maxSide / Math.max(width, height));
    const targetWidth = Math.max(1, Math.round(width * ratio));
    const targetHeight = Math.max(1, Math.round(height * ratio));
    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(drawable, 0, 0, targetWidth, targetHeight);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', quality),
    );
    release();
    return blob;
  } catch (error) {
    console.warn('Failed to create thumbnail:', error);
    return null;
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
};

/** Reads the raw image bytes for a stored ref or inline data URL. Remote URLs return null. */
export const getImageBlob = async (src: string | null | undefined): Promise<Blob | null> => {
  if (!src) return null;
  if (isLocalImageRef(src)) {
    try {
      return (await withStore<Blob | undefined>('readonly', (store) => store.get(src))) ?? null;
    } catch (error) {
      console.warn('Failed to read stored image blob:', error);
      return null;
    }
  }
  if (src.startsWith('data:')) {
    try {
      return dataUrlToBlob(src);
    } catch {
      return null;
    }
  }
  return null;
};

/** Resolves any image source to something an <img> can display. */
export const resolveImageSrc = (src: string): Promise<string> => {
  if (!isLocalImageRef(src)) return Promise.resolve(src);
  const cached = urlCache.get(src);
  if (cached) return Promise.resolve(cached);
  const pending = pendingUrls.get(src);
  if (pending) return pending;

  const task = withStore<Blob | undefined>('readonly', (store) => store.get(src))
    .then((blob) => {
      if (!blob) return '';
      const existing = urlCache.get(src);
      if (existing) return existing;
      const url = URL.createObjectURL(blob);
      urlCache.set(src, url);
      return url;
    })
    .finally(() => {
      pendingUrls.delete(src);
    });
  pendingUrls.set(src, task);
  return task;
};

/** Turns a stored image back into a self-contained data URL (for backup / editing). */
export const getImageDataUrl = async (src: string): Promise<string> => {
  if (!isLocalImageRef(src)) return src;
  try {
    const blob = await withStore<Blob | undefined>('readonly', (store) => store.get(src));
    if (!blob) return '';
    return await blobToDataUrl(blob);
  } catch (error) {
    console.warn('Failed to read stored image:', error);
    return '';
  }
};

const dropImage = async (ref: string) => {
  const cached = urlCache.get(ref);
  if (cached) {
    URL.revokeObjectURL(cached);
    urlCache.delete(ref);
  }
  await withStore('readwrite', (store) => store.delete(ref));
};

export const collectImageRefs = (products: Product[]) => {
  const refs = new Set<string>();
  for (const product of products) {
    for (const value of [
      product.cover_url,
      product.cover_url_2,
      product.thumb_url,
      product.thumb_url_2,
    ]) {
      if (typeof value === 'string' && isLocalImageRef(value)) {
        refs.add(value);
      }
    }
  }
  return refs;
};

/** Deletes blobs no longer referenced by any product. */
export const pruneUnusedImages = async (products: Product[]) => {
  try {
    const keep = collectImageRefs(products);
    const keys = await withStore<IDBValidKey[]>('readonly', (store) => store.getAllKeys());
    const stale = keys.filter(
      (key): key is string => typeof key === 'string' && isLocalImageRef(key) && !keep.has(key),
    );
    await Promise.all(stale.map((ref) => dropImage(ref)));
  } catch (error) {
    console.warn('Failed to prune unused images:', error);
  }
};

/** Moves legacy inline `data:` images into blob storage. Idempotent. */
export const migrateProductImages = async (products: Product[]) => {
  let changed = false;
  const migrateValue = async (value: string | null | undefined) => {
    if (typeof value !== 'string' || !value.startsWith('data:')) return value;
    try {
      const ref = await saveImage(value);
      changed = true;
      return ref;
    } catch (error) {
      console.warn('Image migration failed, keeping inline image:', error);
      return value;
    }
  };

  const migrated = await Promise.all(
    products.map(async (product) => {
      const cover = await migrateValue(product.cover_url);
      const cover2 = await migrateValue(product.cover_url_2);
      if (cover === product.cover_url && cover2 === product.cover_url_2) return product;
      return { ...product, cover_url: cover ?? '', cover_url_2: cover2 ?? null };
    }),
  );

  return { products: migrated, changed };
};

/** Expands stored image refs into data URLs for a portable backup file. */
export const materializeProductImages = async (product: Product): Promise<Product> => ({
  ...product,
  cover_url: await getImageDataUrl(product.cover_url),
  cover_url_2: product.cover_url_2 ? await getImageDataUrl(product.cover_url_2) : product.cover_url_2,
});

/** Imports images from a backup (data URLs) into blob storage. */
export const localizeProductImages = async (product: Product): Promise<Product> => {
  const localizeValue = async (value: string | null | undefined) => {
    if (typeof value !== 'string') return value ?? '';
    if (isLocalImageRef(value)) return '';
    if (!value.startsWith('data:')) return value;
    try {
      return await saveImage(value);
    } catch (error) {
      console.warn('Failed to store imported image, keeping inline:', error);
      return value;
    }
  };

  const cover = await localizeValue(product.cover_url);
  const cover2 = product.cover_url_2 ? await localizeValue(product.cover_url_2) : product.cover_url_2;
  // Thumbnails are regenerated on-device rather than carried in backups.
  return { ...product, cover_url: cover, cover_url_2: cover2 ?? null, thumb_url: null, thumb_url_2: null };
};
