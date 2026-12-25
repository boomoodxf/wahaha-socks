import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Copy, ImageOff, Link2, X } from 'lucide-react';
import { Clipboard } from '@capacitor/clipboard';
import { Product } from '@/types';
import { getCrotchLabel, getMaterialLabel } from '@/lib/filters';
import { useResolvedImages } from '@/hooks/useImageSrc';
import { cn, normalizeStock } from '@/lib/utils';
import { toast } from '@/lib/toast';
import { pushOverlay } from '@/lib/overlay';

export type QuickViewAnchor = {
  left: number;
  top: number;
  width: number;
  height: number;
};

const formatDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, '0')}.${String(
    date.getDate(),
  ).padStart(2, '0')}`;
};

/**
 * Read-only floating preview of a product, opened by long-pressing a home card.
 * Grows out of the pressed card and shrinks back to it when dismissed.
 * Mount inside an <AnimatePresence> so the exit animation can play.
 */
export function ProductQuickView({
  product,
  anchor,
  onClose,
}: {
  product: Product;
  anchor: QuickViewAnchor | null;
  onClose: () => void;
}) {
  const images = [
    product.thumb_url || product.cover_url,
    product.thumb_url_2 || product.cover_url_2,
  ].filter(Boolean) as string[];
  const resolvedImages = useResolvedImages(images);
  const [imageIndex, setImageIndex] = useState(0);
  const [copied, setCopied] = useState<'item' | 'link' | null>(null);
  const copiedTimerRef = useRef<number | null>(null);

  const origin = useRef({
    dx: anchor ? anchor.left + anchor.width / 2 - window.innerWidth / 2 : 0,
    dy: anchor ? anchor.top + anchor.height / 2 - window.innerHeight / 2 : 0,
  }).current;

  useEffect(() => pushOverlay(onClose), [onClose]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(
    () => () => {
      if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
    },
    [],
  );

  const stock = normalizeStock(product.stock);
  const materialLabel = getMaterialLabel(product.material);
  const crotchLabel = getCrotchLabel(product.crotch_type);
  const createdDate = formatDate(product.created_at);
  const safeImageIndex = images.length === 0 ? 0 : imageIndex % images.length;

  const copyText = async (text: string, type: 'item' | 'link') => {
    try {
      await Clipboard.write({ string: text });
      setCopied(type);
      if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = window.setTimeout(() => setCopied(null), 1600);
      toast(type === 'item' ? '已复制品牌与货号' : '已复制商品链接');
    } catch (error) {
      console.error('Failed to copy', error);
      toast('复制失败，请重试', 'error');
    }
  };

  const windowVariants = {
    // Stay fully opaque while growing; fading in with the spring made the
    // pressed card underneath show through the preview mid-animation.
    hidden: { opacity: 1, scale: 0.38, x: origin.dx, y: origin.dy },
    visible: {
      opacity: 1,
      scale: 1,
      x: 0,
      y: 0,
      transition: { type: 'spring' as const, stiffness: 420, damping: 32, mass: 0.9 },
    },
    exit: {
      opacity: 0,
      scale: 0.34,
      x: origin.dx,
      y: origin.dy,
      transition: { duration: 0.2, ease: [0.4, 0, 1, 1] as const },
    },
  };

  const backdropVariants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { duration: 0.2 } },
    exit: { opacity: 0, transition: { duration: 0.18 } },
  };

  const specs: { label: string; value: string; tone?: string }[] = [
    { label: '厚度', value: product.thickness || '—' },
    { label: '材质', value: materialLabel },
    { label: '裆型', value: crotchLabel },
    {
      label: '库存',
      value: String(stock),
      tone: stock === 0 ? 'text-danger' : stock <= 3 ? 'text-amber-600' : 'text-ink',
    },
  ];

  return (
    <motion.div
      className="fixed inset-0 z-[80] flex items-center justify-center px-5"
      initial="hidden"
      animate="visible"
      exit="exit"
      variants={{
        hidden: {},
        visible: {},
        // Keeps the presence mount alive until the shrink animation finishes.
        exit: { opacity: 1, transition: { duration: 0.22 } },
      }}
    >
      <motion.div
        variants={backdropVariants}
        className="absolute inset-0 bg-ink/45"
        aria-hidden
        onClick={onClose}
      />

      <motion.div
        variants={windowVariants}
        role="dialog"
        aria-modal="true"
        aria-label={`${product.brand} 详情预览`}
        className="quick-view-transform relative w-full max-w-[356px]"
      >
        <div className="quick-view-surface flex max-h-[74dvh] flex-col overflow-hidden rounded-sheet border border-black/[0.06] bg-canvas shadow-[0_24px_70px_-18px_rgba(24,30,48,0.5)]">
          <div className="flex shrink-0 items-center justify-between px-3.5 pb-1.5 pt-3">
            <span className="text-[12px] font-semibold text-ink-3">详情预览</span>
            <button
              type="button"
              aria-label="关闭详情预览"
              onClick={onClose}
              className="miuix-icon-btn h-8 w-8 bg-surface-2 text-ink-2"
            >
              <X size={15} strokeWidth={2.4} />
            </button>
          </div>

          <div className="scroll-area min-h-0 flex-1 overflow-y-auto overscroll-contain px-3.5 pb-4">
            {/* Images: horizontal swipe */}
            <div className="relative aspect-[4/3] overflow-hidden rounded-card border border-black/[0.06] bg-surface-2">
              {images.length > 0 ? (
                <>
                  <div
                    className="scroll-area flex h-full w-full snap-x snap-mandatory overflow-x-auto overscroll-contain"
                    onScroll={(event) => {
                      const el = event.currentTarget;
                      if (el.clientWidth <= 0) return;
                      setImageIndex(Math.round(el.scrollLeft / el.clientWidth));
                    }}
                  >
                    {resolvedImages.map((src, index) => (
                      <div key={`${images[index]}-${index}`} className="h-full w-full shrink-0 snap-center">
                        <img
                          src={src || undefined}
                          alt={product.brand || '商品图片'}
                          draggable={false}
                          className="pointer-events-none h-full w-full object-cover"
                        />
                      </div>
                    ))}
                  </div>
                  {images.length > 1 && (
                    <div className="pointer-events-none absolute bottom-2.5 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-ink/35 px-2.5 py-1.5">
                      {images.map((_, index) => (
                        <span
                          key={index}
                          className={
                            index === safeImageIndex
                              ? 'h-1.5 w-4 rounded-full bg-white transition-all duration-200'
                              : 'h-1.5 w-1.5 rounded-full bg-white/50 transition-all duration-200'
                          }
                        />
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-ink-3">
                  <ImageOff size={24} />
                  <span className="text-xs">暂无图片</span>
                </div>
              )}
            </div>

            {/* Title */}
            <div className="mt-3 flex items-start justify-between gap-2 px-0.5">
              <h2 className="min-w-0 break-words text-[20px] font-bold leading-tight tracking-tight text-ink">
                {product.brand}
              </h2>
              <span className="mt-0.5 shrink-0 rounded-full bg-brand-soft px-2.5 py-1 text-xs font-bold text-brand-dark">
                {product.thickness}
              </span>
            </div>
            <div className="mt-1.5 flex items-center gap-2 px-0.5 text-[13px] text-ink-2">
              <span className="min-w-0 truncate">
                {product.item_no ? `货号 ${product.item_no}` : '暂无货号'}
              </span>
              {product.item_no && (
                <button
                  type="button"
                  aria-label="复制品牌与货号"
                  onClick={() => void copyText(`${product.brand} ${product.item_no}`, 'item')}
                  className="miuix-press inline-flex h-6 shrink-0 items-center gap-1 rounded-full border border-black/[0.06] bg-surface px-2 text-[11px] font-semibold text-brand-dark"
                >
                  {copied === 'item' ? (
                    <Check size={11} className="text-emerald-600" />
                  ) : (
                    <Copy size={11} />
                  )}
                  {copied === 'item' ? '已复制' : '复制'}
                </button>
              )}
            </div>

            {/* Specs (read-only) */}
            <div className="mt-3 grid grid-cols-2 gap-2">
              {specs.map((spec) => (
                <div key={spec.label} className="miuix-card min-w-0 px-2.5 py-2.5">
                  <p className="text-[11px] font-medium text-ink-3">{spec.label}</p>
                  <p
                    className={cn(
                      'mt-0.5 truncate text-[15px] font-semibold tabular-nums',
                      spec.tone || 'text-ink',
                    )}
                  >
                    {spec.value}
                  </p>
                </div>
              ))}
            </div>

            {/* Link */}
            {product.link && (
              <section className="miuix-card mt-2.5 p-3.5">
                <div className="flex items-center gap-1.5 text-brand">
                  <Link2 size={14} />
                  <h3 className="text-[12px] font-semibold text-ink-2">商品链接</h3>
                </div>
                <p className="mt-1.5 max-h-16 overflow-y-auto whitespace-pre-wrap break-all text-[13px] leading-relaxed text-ink-2">
                  {product.link}
                </p>
                <button
                  type="button"
                  onClick={() => void copyText(product.link!, 'link')}
                  className="miuix-btn-primary mt-2.5 h-9 w-full gap-1.5 text-[13px]"
                >
                  {copied === 'link' ? <Check size={14} /> : <Copy size={14} />}
                  {copied === 'link' ? '已复制链接' : '复制链接'}
                </button>
              </section>
            )}

            {/* Comment */}
            {product.comment && (
              <section className="miuix-card mt-2.5 p-3.5">
                <h3 className="text-[12px] font-semibold text-ink-2">备注</h3>
                <p className="mt-1.5 whitespace-pre-wrap break-words text-[14px] leading-relaxed text-ink">
                  {product.comment}
                </p>
              </section>
            )}

            {createdDate && (
              <p className="pt-3 text-center text-[11px] text-ink-3">收录于 {createdDate}</p>
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
