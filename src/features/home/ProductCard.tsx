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
        'inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-1 text-[10px] font-semibold leading-none tabular-nums',
        tone,
      )}
    >
      {stock <= 3 && <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />}
      {stock}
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
                  className={cn(
                    'pointer-events-none h-full w-full object-cover',
                    stock === 0 && 'opacity-85 saturate-[.45]',
                  )}
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/[0.12] to-transparent" />
                {product.cover_url_2 && (
                  <span className="absolute right-2 top-2 flex h-6 items-center gap-1 rounded-full bg-ink/40 px-2 text-[10px] font-semibold text-white ring-1 ring-white/20">
                    <Images size={11} />
                    2
                  </span>
                )}
              </div>
              <div className="px-3 pb-2.5 pt-2.5">
                <div className="flex items-center justify-between gap-1.5">
                  <p className="min-w-0 truncate text-[15px] font-semibold leading-snug tracking-tight text-ink">
                    {product.brand}
                  </p>
                  <StockBadge stock={stock} />
                </div>
                <div className="mt-1.5 flex min-w-0 items-center gap-1.5">
                  <span className="shrink-0 rounded-md bg-brand-soft px-1.5 py-0.5 text-[11px] font-semibold leading-none text-brand-dark">
                    {product.thickness}
                  </span>
                  <span className="min-w-0 truncate text-xs text-ink-2">
                    {getMaterialLabel(product.material)}
                  </span>
                </div>
                <p className="mt-1.5 h-4 truncate text-[11px] leading-4 tabular-nums text-ink-3">
                  {product.item_no ? `货号 ${product.item_no}` : '\u00A0'}
                </p>
              </div>
            </>
          ) : (
            <div className="px-3 py-2.5">
              <div className="flex items-center justify-between gap-1.5">
                <p className="min-w-0 truncate text-[15px] font-semibold leading-snug tracking-tight text-ink">
                  {product.brand}
                </p>
                <StockBadge stock={stock} />
              </div>
              <div className="mt-1.5 flex min-w-0 items-center gap-1.5">
                <span className="shrink-0 rounded-md bg-brand-soft px-1.5 py-0.5 text-[11px] font-semibold leading-none text-brand-dark">
                  {product.thickness}
                </span>
                <span className="min-w-0 truncate text-xs text-ink-2">
                  {getMaterialLabel(product.material)}
                </span>
              </div>
              <p className="mt-1.5 h-4 truncate text-[11px] leading-4 tabular-nums text-ink-3">
                {product.item_no ? `货号 ${product.item_no}` : '\u00A0'}
              </p>
            </div>
          )}
        </div>
      </Link>
    </div>
  );
});
