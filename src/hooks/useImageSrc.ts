import { useEffect, useState } from 'react';
import { getCachedImageUrl, isLocalImageRef, resolveImageSrc } from '@/lib/imageStore';

const initialSrc = (src?: string | null) => {
  if (!src) return '';
  if (!isLocalImageRef(src)) return src;
  return getCachedImageUrl(src) ?? '';
};

/** Resolves a product image field (inline URL or `localimg:` ref) for display. */
export function useImageSrc(src?: string | null) {
  const [resolved, setResolved] = useState(() => initialSrc(src));

  useEffect(() => {
    if (!src) {
      setResolved('');
      return;
    }
    if (!isLocalImageRef(src)) {
      setResolved(src);
      return;
    }
    const cached = getCachedImageUrl(src);
    if (cached) {
      setResolved(cached);
      return;
    }
    let cancelled = false;
    // Keep showing the previous image while the next one resolves to avoid a
    // blank flash (e.g. when the grid swaps an original for its thumbnail).
    resolveImageSrc(src)
      .then((url) => {
        if (!cancelled) setResolved(url);
      })
      .catch(() => {
        if (!cancelled) setResolved('');
      });
    return () => {
      cancelled = true;
    };
  }, [src]);

  return resolved;
}

/** Resolves a list of image sources, preserving order and length. */
export function useResolvedImages(sources: string[]) {
  const key = sources.join('\u0001');
  const [state, setState] = useState(() => ({
    key,
    list: sources.map((src) => initialSrc(src)),
  }));

  useEffect(() => {
    let cancelled = false;
    Promise.all(
      sources.map((src) =>
        isLocalImageRef(src)
          ? resolveImageSrc(src).catch(() => '')
          : Promise.resolve(src),
      ),
    ).then((list) => {
      if (!cancelled) setState({ key, list });
    });
    return () => {
      cancelled = true;
    };
    // `key` already encodes the contents of `sources`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (state.key !== key) {
    return sources.map((src) => initialSrc(src));
  }
  return state.list;
}
