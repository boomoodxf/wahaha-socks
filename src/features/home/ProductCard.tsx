import { memo, useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { Link } from 'react-router-dom';
import { Images } from 'lucide-react';
import type { Product } from '@/types';
import type { QuickViewAnchor } from '@/components/ProductQuickView';
import { ResolvedImage } from '@/components/ResolvedImage';
import { getMaterialLabel } from '@/lib/filters';
import { cn, normalizeStock } from '@/lib/utils';

function StockBadge({ stock }: { stock: number }) {
  const tone =
    stock === 0
      ? 'bg-danger/10 text-danger'
      : stock <= 3
        ? 'bg-amber-50 text-amber-600'
        : 'bg-surface-2 text-ink-2';

  return (
    <span
      aria-label={`库存 ${stock}`}
      className={cn(
        'shrink-0 rounded-full px-1.5 py-1 text-[10px] font-semibold leading-none tabular-nums',
        tone,
      )}
    >
      库存 {stock}
    </span>
  );
}

export type ProductCardProps = {
  product: Product;
  hideImages: boolean;
  animate: boolean;
  animationDelay: number;
  quickViewActive: boolean;
  onLongPress: (product: Product, anchor: QuickViewAnchor) => void;
};

/**
 * Grid card for the home page. Memoized so typing in search / changing filters
 * only re-renders cards whose props actually changed. Long-press state is kept
 * local to each card.
 */
export const ProductCard = memo(function ProductCard({
  product,
  hideImages,
  animate,
  animationDelay,
  quickViewActive,
  onLongPress,
}: ProductCardProps) {
  const pressTimerRef = useRef<number | null>(null);
  const pressStartRef = useRef<{ x: number; y: number } | null>(null);
  const longPressFiredRef = useRef(false);

  useEffect(
    () => () => {
      if (pressTimerRef.current) window.clearTimeout(pressTimerRef.current);
    },
    [],
  );

  const cancelLongPress = () => {
    if (pressTimerRef.current) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    pressStartRef.current = null;
  };

  const startLongPress = (event: ReactPointerEvent<HTMLAnchorElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    cancelLongPress();
    longPressFiredRef.current = false;
    pressStartRef.current = { x: event.clientX, y: event.clientY };
    const card = event.currentTarget;
    pressTimerRef.current = window.setTimeout(() => {
      pressTimerRef.current = null;
      longPressFiredRef.current = true;
      const rect = card.getBoundingClientRect();
      onLongPress(product, {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
      });
      try {
        navigator.vibrate?.(8);
      } catch {
        /* vibration is best-effort */
      }
    }, 450);
  };

  const moveLongPress = (event: ReactPointerEvent<HTMLAnchorElement>) => {
    const start = pressStartRef.current;
    if (!start || !pressTimerRef.current) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) {
      cancelLongPress();
    }
  };

  const endLongPress = () => {
    cancelLongPress();
    if (longPressFiredRef.current) {
      window.setTimeout(() => {
        longPressFiredRef.current = false;
      }, 80);
    }
  };

  const stock = normalizeStock(product.stock);

  return (
    <div
      className={cn('product-card', animate && 'fade-up')}
      style={animate ? { animationDelay: `${animationDelay}ms` } : undefined}
    >
      <Link
        to={`/product/${encodeURIComponent(String(product.id))}`}
        className={cn('miuix-press block select-none', quickViewActive && 'quick-view-source')}
        draggable={false}
        onPointerDown={startLongPress}
        onPointerMove={moveLongPress}
        onPointerUp={endLongPress}
        onPointerCancel={endLongPress}
        onPointerLeave={cancelLongPress}
        onContextMenu={(event) => event.preventDefault()}
        onClick={(event) => {
          if (longPressFiredRef.current) {
            event.preventDefault();
            event.stopPropagation();
            longPressFiredRef.current = false;
          }
        }}
      >
        <div className="miuix-card overflow-hidden">
          {!hideImages ? (
            <>
              <div className="relative aspect-[3/4] overflow-hidden bg-surface-2">
                <ResolvedImage
                  src={product.thumb_url || product.cover_url}
                  alt={product.brand || '商品图片'}
                  loading="lazy"
                  decoding="async"
                  className="pointer-events-none h-full w-full object-cover"
                />
                {product.cover_url_2 && (
                  <span className="absolute right-2 top-2 flex h-6 items-center gap-1 rounded-full bg-ink/45 px-2 text-[10px] font-semibold text-white">
                    <Images size={11} />
                    2
                  </span>
                )}
              </div>
              <div className="px-3 pb-3 pt-2.5">
                <div className="flex items-center justify-between gap-1.5">
                  <p className="min-w-0 truncate text-[15px] font-semibold leading-snug text-ink">
                    {product.brand}
                  </p>
                  <StockBadge stock={stock} />
                </div>
                <p className="mt-1 truncate text-xs text-ink-2">
                  <span className="font-semibold text-brand-dark">{product.thickness}</span>
                  <span className="mx-1 text-ink-3">·</span>
                  {getMaterialLabel(product.material)}
                  {product.item_no && (
                    <>
                      <span className="mx-1 text-ink-3">·</span>
                      {product.item_no}
                    </>
                  )}
                </p>
              </div>
            </>
          ) : (
            <div className="px-3.5 py-3">
              <div className="flex items-center justify-between gap-1.5">
                <p className="min-w-0 truncate text-[15px] font-semibold leading-snug text-ink">
                  {product.brand}
                </p>
                <StockBadge stock={stock} />
              </div>
              <p className="mt-1 truncate text-xs text-ink-2">
                <span className="font-semibold text-brand-dark">{product.thickness}</span>
                <span className="mx-1 text-ink-3">·</span>
                {getMaterialLabel(product.material)}
              </p>
              {product.item_no && (
                <p className="mt-1.5 truncate text-[11px] tabular-nums text-ink-3">
                  货号 {product.item_no}
                </p>
              )}
            </div>
          )}
        </div>
      </Link>
    </div>
  );
});
