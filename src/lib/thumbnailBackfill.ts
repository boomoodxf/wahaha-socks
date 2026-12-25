import { useProductStore } from '@/store/useProductStore';
import {
  createThumbnailBlob,
  getImageBlob,
  isLocalImageRef,
  saveImageBlob,
} from '@/lib/imageStore';
import type { Product } from '@/types';

const THUMB_MAX_SIDE = 480;
const THUMB_QUALITY = 0.7;

let running: Promise<void> | null = null;

const buildThumbRef = async (fullSrc: string | null | undefined) => {
  if (!fullSrc || !isLocalImageRef(fullSrc)) return null;
  const blob = await getImageBlob(fullSrc);
  if (!blob) return null;
  const thumb = await createThumbnailBlob(blob, THUMB_MAX_SIDE, THUMB_QUALITY);
  if (!thumb) return null;
  return saveImageBlob(thumb);
};

/**
 * Generates grid/quick-view thumbnails for products that do not have one yet
 * (older data, imported backups, remote URLs are skipped). Runs in the
 * background after startup; safe to call repeatedly.
 */
export const backfillMissingThumbnails = () => {
  if (running) return running;
  const task = (async () => {
    try {
      const initial = useProductStore.getState().products;
      const pending = initial.filter(
        (product) =>
          (isLocalImageRef(product.cover_url) && !product.thumb_url) ||
          (isLocalImageRef(product.cover_url_2) && !product.thumb_url_2),
      );
      if (pending.length === 0) return;

      for (const product of pending) {
        const thumb = isLocalImageRef(product.cover_url) && !product.thumb_url
          ? await buildThumbRef(product.cover_url)
          : product.thumb_url;
        const thumb2 = isLocalImageRef(product.cover_url_2) && !product.thumb_url_2
          ? await buildThumbRef(product.cover_url_2)
          : product.thumb_url_2;
        if (!thumb && !thumb2) continue;
        // Apply onto the latest state so concurrent edits are not clobbered.
        const latest = useProductStore.getState().products;
        const patched: Product[] = latest.map((item) =>
          String(item.id) === String(product.id)
            ? {
                ...item,
                thumb_url: item.thumb_url || thumb || null,
                thumb_url_2: item.thumb_url_2 || thumb2 || null,
              }
            : item,
        );
        useProductStore.getState().setProducts(patched);
      }
    } catch (error) {
      console.warn('Thumbnail backfill failed:', error);
    }
  })();
  running = task;
  // Clear the guard in a microtask so an immediately-finished run (nothing
  // pending) cannot leave `running` stuck on a resolved promise.
  void task.finally(() => {
    if (running === task) running = null;
  });
  return task;
};
