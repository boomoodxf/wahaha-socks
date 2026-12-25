import { useCallback, useEffect, useRef, useState, type Touch, type TouchEvent as ReactTouchEvent } from 'react';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { pushOverlay } from '@/lib/overlay';
import { useResolvedImages } from '@/hooks/useImageSrc';

interface ImageViewerProps {
  images: string[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  alt?: string;
}

const MIN_SCALE = 1;
const MAX_SCALE = 4;
const EASE = 'cubic-bezier(0.22, 0.61, 0.36, 1)';

type GestureMode = 'none' | 'undecided' | 'pan' | 'pinch' | 'swipe' | 'dismiss';

interface Gesture {
  mode: GestureMode;
  startX: number;
  startY: number;
  startTime: number;
  baseX: number;
  baseY: number;
  startDist: number;
  startScale: number;
  midX: number;
  midY: number;
  lastY: number;
  lastTime: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const distance = (a: Touch, b: Touch) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);

export function ImageViewer({ images, index, onIndexChange, onClose, alt }: ImageViewerProps) {
  const count = images.length;
  const resolvedImages = useResolvedImages(images);
  const safeIndex = count === 0 ? 0 : ((index % count) + count) % count;

  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const baseSizeRef = useRef({ w: 0, h: 0 });
  const gestureRef = useRef<Gesture | null>(null);
  const viewRef = useRef({ scale: 1, x: 0, y: 0 });
  const [zoomed, setZoomed] = useState(false);

  const applyTransform = useCallback((animate: boolean) => {
    const node = contentRef.current;
    if (!node) return;
    const view = viewRef.current;
    node.style.transition = animate ? `transform 0.26s ${EASE}` : 'none';
    node.style.transform = `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})`;

    const container = containerRef.current;
    if (container) {
      const dismissProgress = view.scale <= 1.01 && view.y > 0 ? Math.max(0, view.y) / 420 : 0;
      container.style.opacity = String(clamp(1 - dismissProgress * 0.8, 0.25, 1));
    }
  }, []);

  const resetView = useCallback(() => {
    viewRef.current = { scale: 1, x: 0, y: 0 };
    applyTransform(false);
    setZoomed(false);
  }, [applyTransform]);

  useEffect(() => pushOverlay(onClose), [onClose]);

  useEffect(() => {
    resetView();
  }, [safeIndex, resetView]);

  const clampView = useCallback(() => {
    const view = viewRef.current;
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const maxX = Math.max(0, (baseSizeRef.current.w * view.scale - rect.width) / 2);
    const maxY = Math.max(0, (baseSizeRef.current.h * view.scale - rect.height) / 2);
    view.x = clamp(view.x, -maxX, maxX);
    view.y = clamp(view.y, -maxY, maxY);
  }, []);

  const handleTouchStart = (event: ReactTouchEvent) => {
    const touches = event.touches;
    const container = containerRef.current;
    if (!container) return;
    const view = viewRef.current;

    if (touches.length === 2) {
      const rect = container.getBoundingClientRect();
      const [a, b] = [touches[0], touches[1]];
      gestureRef.current = {
        mode: 'pinch',
        startX: 0,
        startY: 0,
        startTime: performance.now(),
        baseX: view.x,
        baseY: view.y,
        startDist: distance(a, b),
        startScale: view.scale,
        midX: (a.clientX + b.clientX) / 2 - (rect.left + rect.width / 2),
        midY: (a.clientY + b.clientY) / 2 - (rect.top + rect.height / 2),
        lastY: 0,
        lastTime: performance.now(),
      };
      return;
    }

    if (touches.length === 1) {
      const touch = touches[0];
      gestureRef.current = {
        mode: 'undecided',
        startX: touch.clientX,
        startY: touch.clientY,
        startTime: performance.now(),
        baseX: view.x,
        baseY: view.y,
        startDist: 0,
        startScale: view.scale,
        midX: 0,
        midY: 0,
        lastY: touch.clientY,
        lastTime: performance.now(),
      };
    }
  };

  const handleTouchMove = (event: ReactTouchEvent) => {
    const gesture = gestureRef.current;
    if (!gesture) return;
    const view = viewRef.current;
    const touches = event.touches;

    if (gesture.mode === 'pinch') {
      if (touches.length < 2) return;
      const [a, b] = [touches[0], touches[1]];
      const nextScale = clamp(
        gesture.startScale * (distance(a, b) / Math.max(1, gesture.startDist)),
        MIN_SCALE,
        MAX_SCALE,
      );
      const ratio = nextScale / gesture.startScale;
      view.scale = nextScale;
      view.x = gesture.midX + (gesture.baseX - gesture.midX) * ratio;
      view.y = gesture.midY + (gesture.baseY - gesture.midY) * ratio;
      applyTransform(false);
      return;
    }

    const touch = touches[0];
    if (!touch) return;

    const dx = touch.clientX - gesture.startX;
    const dy = touch.clientY - gesture.startY;

    if (gesture.mode === 'undecided') {
      if (Math.hypot(dx, dy) < 6) return;
      if (view.scale > 1.01) {
        gesture.mode = 'pan';
        gesture.baseX = view.x;
        gesture.baseY = view.y;
      } else if (Math.abs(dx) > Math.abs(dy) && count > 1) {
        gesture.mode = 'swipe';
      } else if (dy > 0) {
        gesture.mode = 'dismiss';
      } else {
        gesture.mode = 'none';
        return;
      }
    }

    gesture.lastY = touch.clientY;
    gesture.lastTime = performance.now();

    if (gesture.mode === 'pan') {
      view.x = gesture.baseX + dx;
      view.y = gesture.baseY + dy;
      applyTransform(false);
    } else if (gesture.mode === 'swipe') {
      const atEdge = (dx > 0 && safeIndex === 0) || (dx < 0 && safeIndex === count - 1);
      view.x = atEdge ? dx * 0.28 : dx;
      applyTransform(false);
    } else if (gesture.mode === 'dismiss') {
      view.y = Math.max(0, dy);
      applyTransform(false);
    }
  };

  const handleTouchEnd = (event: ReactTouchEvent) => {
    const gesture = gestureRef.current;
    if (!gesture) return;
    const view = viewRef.current;

    // One finger lifted after pinch: keep panning with the remaining finger.
    if (gesture.mode === 'pinch' && event.touches.length === 1) {
      if (view.scale < 1.03) {
        resetView();
        gestureRef.current = null;
        return;
      }
      const touch = event.touches[0];
      gestureRef.current = {
        ...gesture,
        mode: 'pan',
        startX: touch.clientX,
        startY: touch.clientY,
        baseX: view.x,
        baseY: view.y,
        lastY: touch.clientY,
        lastTime: performance.now(),
      };
      applyTransform(false);
      return;
    }

    if (event.touches.length > 0) return;
    gestureRef.current = null;

    if (gesture.mode === 'undecided') {
      const elapsed = performance.now() - gesture.startTime;
      const tap = event.changedTouches[0];
      if (elapsed < 320 && tap) {
        const container = containerRef.current;
        if (container) {
          const rect = container.getBoundingClientRect();
          const px = tap.clientX - (rect.left + rect.width / 2);
          const py = tap.clientY - (rect.top + rect.height / 2);
          if (view.scale > 1.01) {
            viewRef.current = { scale: 1, x: 0, y: 0 };
            setZoomed(false);
          } else {
            const target = 2.2;
            viewRef.current = {
              scale: target,
              x: px * (1 - target),
              y: py * (1 - target),
            };
            clampView();
            setZoomed(true);
          }
          applyTransform(true);
        }
      }
      return;
    }

    if (gesture.mode === 'pinch') {
      if (view.scale < 1.03) {
        resetView();
      } else {
        clampView();
        applyTransform(true);
        setZoomed(view.scale > 1.05);
      }
      return;
    }

    if (gesture.mode === 'pan') {
      clampView();
      applyTransform(true);
      return;
    }

    if (gesture.mode === 'swipe') {
      const rect = containerRef.current?.getBoundingClientRect();
      const width = rect?.width ?? 360;
      const elapsed = Math.max(1, performance.now() - gesture.startTime);
      const velocity = view.x / elapsed;
      const threshold = Math.max(56, width * 0.18);
      const shouldSwitch = Math.abs(view.x) > threshold || Math.abs(velocity) > 0.55;

      if (shouldSwitch && view.x < 0 && safeIndex < count - 1) {
        onIndexChange(safeIndex + 1);
      } else if (shouldSwitch && view.x > 0 && safeIndex > 0) {
        onIndexChange(safeIndex - 1);
      } else {
        view.x = 0;
        applyTransform(true);
      }
      return;
    }

    if (gesture.mode === 'dismiss') {
      const elapsed = Math.max(1, performance.now() - gesture.startTime);
      const velocityY = (gesture.lastY - gesture.startY) / elapsed;
      if (view.y > 110 || velocityY > 0.6) {
        onClose();
      } else {
        view.y = 0;
        applyTransform(true);
      }
    }
  };

  if (count === 0) return null;

  return (
    <motion.div
      className="fixed inset-0 z-[70] overflow-hidden bg-black"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
    >
      <div
        ref={containerRef}
        className="no-select absolute inset-0 flex items-center justify-center overflow-hidden"
        style={{ touchAction: 'none' }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
      >
        <div ref={contentRef} className="will-change-transform">
          <img
            ref={imgRef}
            src={resolvedImages[safeIndex] || undefined}
            alt={alt || '商品图片'}
            draggable={false}
            onLoad={() => {
              const node = imgRef.current;
              if (!node) return;
              const rect = node.getBoundingClientRect();
              if (rect.width > 0 && rect.height > 0) {
                baseSizeRef.current = { w: rect.width, h: rect.height };
              }
            }}
            className="pointer-events-none block max-w-[100vw] object-contain"
            style={{ maxHeight: '100dvh', maxWidth: '100vw' }}
          />
        </div>
      </div>

      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between px-4 pb-3"
        style={{ paddingTop: 'max(env(safe-area-inset-top), 16px)' }}
      >
        <span className="pointer-events-auto rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold tabular-nums text-white">
          {safeIndex + 1} / {count}
        </span>
        <button
          type="button"
          aria-label="关闭图片预览"
          onClick={onClose}
          className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white transition-transform duration-150 active:scale-90"
        >
          <X size={22} />
        </button>
      </div>

      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col items-center gap-3 px-6"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 20px)' }}
      >
        {count > 1 && (
          <div className="flex items-center gap-1.5">
            {images.map((_, itemIndex) => (
              <span
                key={itemIndex}
                className={
                  itemIndex === safeIndex
                    ? 'h-1.5 w-4 rounded-full bg-white transition-all duration-200'
                    : 'h-1.5 w-1.5 rounded-full bg-white/40 transition-all duration-200'
                }
              />
            ))}
          </div>
        )}
        <span className="rounded-full bg-black/45 px-3 py-1 text-[11px] font-medium text-white/75">
          {zoomed
            ? '拖动查看细节 · 再次轻点还原'
            : count > 1
              ? '轻点放大 · 双指缩放 · 左右滑动切换 · 下滑关闭'
              : '轻点放大 · 双指缩放 · 下滑关闭'}
        </span>
      </div>
    </motion.div>
  );
}
