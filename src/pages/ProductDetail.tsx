import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Pencil, Trash2, Copy, Check, Link2, ImageOff, PackageX, Minus, Plus } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { useProductStore } from '@/store/useProductStore';
import { Clipboard } from '@capacitor/clipboard';
import { pageTransition, pageVariants } from '@/lib/pageTransition';
import { ImageViewer } from '@/components/ImageViewer';
import { useResolvedImages } from '@/hooks/useImageSrc';
import { confirmAction } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import { getCrotchLabel, getMaterialLabel } from '@/lib/filters';
import { cn, MAX_STOCK, normalizeStock } from '@/lib/utils';

const formatDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, '0')}.${String(
    date.getDate(),
  ).padStart(2, '0')}`;
};

export default function ProductDetail({ direction }: { direction: 'forward' | 'backward' }) {
  const navigate = useNavigate();
  const { id } = useParams();
  const { products, deleteProduct, updateProduct } = useProductStore();
  const [isCopiedItem, setIsCopiedItem] = useState(false);
  const [isCopiedLink, setIsCopiedLink] = useState(false);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [slideDirection, setSlideDirection] = useState(1);
  const [showImageModal, setShowImageModal] = useState(false);
  const [stockDraft, setStockDraft] = useState<string | null>(null);
  const [stockSaved, setStockSaved] = useState(false);
  const stockSavedTimerRef = useRef<number | null>(null);
  const previousProductIdRef = useRef<string | null>(null);

  const safeDecode = (value: string) => {
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  };

  const routeId = id ? safeDecode(id) : '';
  const product = products.find((p) => String(p.id) === String(routeId)) || null;

  useEffect(() => {
    const productId = product?.id ?? null;
    if (previousProductIdRef.current !== productId) {
      previousProductIdRef.current = productId;
      setCurrentImageIndex(0);
      setSlideDirection(1);
      setShowImageModal(false);
      setStockDraft(null);
      setStockSaved(false);
    }
  }, [product?.id]);

  useEffect(
    () => () => {
      if (stockSavedTimerRef.current) window.clearTimeout(stockSavedTimerRef.current);
    },
    [],
  );

  const handleDelete = async () => {
    if (!product) return;
    const confirmed = await confirmAction({
      title: '删除这件商品？',
      description: `${product.brand}${
        product.item_no ? ` · 货号 ${product.item_no}` : ''
      } 将从收藏中永久移除，无法恢复。`,
      confirmText: '删除',
      tone: 'danger',
    });
    if (!confirmed) return;
    deleteProduct(product.id);
    toast('已删除');
    navigate('/', { replace: true });
  };

  const copyToClipboard = async (text: string, type: 'item' | 'link') => {
    try {
      await Clipboard.write({ string: text });
      if (type === 'item') {
        setIsCopiedItem(true);
        window.setTimeout(() => setIsCopiedItem(false), 1800);
        toast('已复制品牌与货号');
      } else {
        setIsCopiedLink(true);
        window.setTimeout(() => setIsCopiedLink(false), 1800);
        toast('已复制商品链接');
      }
    } catch (error) {
      console.error('Failed to copy', error);
      toast('复制失败，请重试', 'error');
    }
  };

  const images = product ? ([product.cover_url, product.cover_url_2].filter(Boolean) as string[]) : [];
  const resolvedImages = useResolvedImages(images);

  if (!product) {
    return (
      <motion.div
        className="page-shell flex flex-col items-center justify-center gap-3 bg-canvas px-8 text-center"
        custom={direction}
        variants={pageVariants}
        initial="enter"
        animate="center"
        exit="exit"
        transition={pageTransition}
      >
        <div className="miuix-card flex h-16 w-16 items-center justify-center rounded-card text-ink-3">
          <PackageX size={26} />
        </div>
        <p className="text-[16px] font-semibold text-ink">商品不存在或已被删除</p>
        <button
          type="button"
          onClick={() => navigate('/', { replace: true })}
          className="miuix-btn-primary mt-2 h-10 rounded-full px-5 text-sm"
        >
          返回首页
        </button>
      </motion.div>
    );
  }

  const safeImageIndex = images.length === 0 ? 0 : currentImageIndex % images.length;
  const heroSrc = resolvedImages[safeImageIndex];
  const hasMultipleImages = images.length > 1;
  const materialLabel = getMaterialLabel(product.material);
  const crotchLabel = getCrotchLabel(product.crotch_type);
  const createdDate = formatDate(product.created_at);

  const nextImage = () => {
    if (images.length === 0) return;
    setSlideDirection(1);
    setCurrentImageIndex((prev) => (prev + 1) % images.length);
  };

  const prevImage = () => {
    if (images.length === 0) return;
    setSlideDirection(-1);
    setCurrentImageIndex((prev) => (prev - 1 + images.length) % images.length);
  };

  const stock = normalizeStock(product.stock);
  const specs = [
    { label: '厚度', value: product.thickness || '—', alert: false },
    { label: '材质', value: materialLabel, alert: false },
    { label: '裆型', value: crotchLabel, alert: false },
  ];

  const flashStockSaved = () => {
    setStockSaved(true);
    if (stockSavedTimerRef.current) window.clearTimeout(stockSavedTimerRef.current);
    stockSavedTimerRef.current = window.setTimeout(() => setStockSaved(false), 1400);
  };

  const applyStock = (next: number) => {
    const clamped = Math.min(MAX_STOCK, Math.max(0, Math.floor(next)));
    if (clamped === stock) return;
    updateProduct({ ...product, stock: clamped });
    flashStockSaved();
  };

  const bumpStock = (delta: number) => {
    const draftNumber = stockDraft === null ? null : Number.parseInt(stockDraft || '0', 10);
    const base =
      draftNumber === null || Number.isNaN(draftNumber)
        ? stock
        : Math.min(MAX_STOCK, Math.max(0, draftNumber));
    setStockDraft(null);
    applyStock(base + delta);
  };

  const commitStockDraft = () => {
    if (stockDraft === null) return;
    const parsed = Number.parseInt(stockDraft, 10);
    const next = Number.isFinite(parsed) ? parsed : stock;
    setStockDraft(null);
    applyStock(next);
  };

  return (
    <motion.div
      className="page-shell flex flex-col bg-canvas"
      custom={direction}
      variants={pageVariants}
      initial="enter"
      animate="center"
      exit="exit"
      transition={pageTransition}
    >
      <header
        className="relative z-20 shrink-0 px-4"
        style={{ paddingTop: 'max(env(safe-area-inset-top), 35px)' }}
      >
        <div className="flex h-14 items-center justify-between">
          <button
            type="button"
            aria-label="返回"
            onClick={() => navigate(-1)}
            className="miuix-icon-btn -ml-2 h-10 w-10"
          >
            <ArrowLeft size={22} />
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="编辑商品"
              onClick={() => navigate(`/edit/${product.id}`)}
              className="miuix-icon-btn h-10 w-10"
            >
              <Pencil size={18} />
            </button>
            <button
              type="button"
              aria-label="删除商品"
              onClick={() => void handleDelete()}
              className="miuix-icon-btn -mr-2 h-10 w-10"
            >
              <Trash2 size={18} />
            </button>
          </div>
        </div>
      </header>

      <div className="scroll-area relative min-h-0 flex-1 overflow-y-auto pb-10">
        {/* Hero image */}
        <div className="px-3">
          <div
            className="gpu-layer relative w-full overflow-hidden rounded-sheet bg-surface-2 border border-black/[0.06]"
            style={{ aspectRatio: '3 / 4', maxHeight: '58dvh' }}
          >
            {images.length > 0 ? (
              <AnimatePresence initial={false} custom={slideDirection} mode="sync">
                <motion.img
                  key={images[safeImageIndex]}
                  src={heroSrc || undefined}
                  alt={product.brand || '商品图片'}
                  custom={slideDirection}
                  className="absolute inset-0 h-full w-full object-cover"
                  variants={{
                    enter: (dir: number) => ({ x: dir > 0 ? '100%' : '-100%' }),
                    center: { x: 0 },
                    exit: (dir: number) => ({ x: dir > 0 ? '-100%' : '100%' }),
                  }}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{ duration: 0.24, ease: [0.22, 0.61, 0.36, 1] }}
                  drag={hasMultipleImages ? 'x' : false}
                  dragConstraints={{ left: 0, right: 0 }}
                  dragElastic={0.16}
                  onTap={() => setShowImageModal(true)}
                  onDragEnd={(_, info) => {
                    if (!hasMultipleImages) return;
                    if (info.offset.x < -56) {
                      nextImage();
                    } else if (info.offset.x > 56) {
                      prevImage();
                    }
                  }}
                />
              </AnimatePresence>
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-ink-3">
                <ImageOff size={26} />
                <span className="text-sm">暂无图片</span>
              </div>
            )}

            {hasMultipleImages && (
              <>
                <span className="pointer-events-none absolute right-3 top-3 rounded-full bg-ink/45 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-white">
                  {safeImageIndex + 1}/{images.length}
                </span>
                <div className="pointer-events-none absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-ink/35 px-2.5 py-1.5">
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
              </>
            )}

            <span className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-ink/35 px-2.5 py-1 text-[11px] font-medium text-white/85">
              轻点查看大图
            </span>
          </div>
        </div>

        <div className="space-y-3 px-3 pt-4">
          {/* Title */}
          <div className="px-1.5">
            <div className="flex items-start justify-between gap-3">
              <h1 className="min-w-0 break-words text-[26px] font-bold leading-tight tracking-tight text-ink">
                {product.brand}
              </h1>
              <span className="mt-1 shrink-0 rounded-full bg-brand-soft px-3 py-1 text-xs font-bold text-brand-dark">
                {product.thickness}
              </span>
            </div>
            <div className="mt-2 flex items-center gap-2 text-sm text-ink-2">
              <span>{product.item_no ? `货号 ${product.item_no}` : '暂无货号'}</span>
              {product.item_no && (
                <button
                  type="button"
                  aria-label="复制品牌与货号"
                  onClick={() => void copyToClipboard(`${product.brand} ${product.item_no}`, 'item')}
                  className="miuix-press inline-flex h-7 items-center gap-1 rounded-full bg-surface px-2.5 text-xs font-semibold text-brand-dark border border-black/[0.06]"
                >
                  {isCopiedItem ? (
                    <Check size={12} className="text-emerald-600" />
                  ) : (
                    <Copy size={12} />
                  )}
                  {isCopiedItem ? '已复制' : '复制'}
                </button>
              )}
            </div>
          </div>

          {/* Specs */}
          <div className="grid grid-cols-2 gap-2">
            {specs.map((spec) => (
              <div
                key={spec.label}
                className="miuix-card min-w-0 px-3 py-3"
              >
                <p className="text-[11px] font-medium text-ink-3">{spec.label}</p>
                <p className="mt-0.5 truncate text-[15px] font-semibold tabular-nums text-ink">
                  {spec.value}
                </p>
              </div>
            ))}

            {/* Inline stock quick editor */}
            <div className="miuix-card min-w-0 px-2.5 py-2.5">
              <div className="flex items-center justify-between gap-1 px-0.5">
                <p className="text-[11px] font-medium text-ink-3">库存</p>
                <span
                  role="status"
                  aria-live="polite"
                  className={cn(
                    'text-[10px] font-semibold text-brand transition-opacity duration-200',
                    stockSaved && stockDraft === null ? 'opacity-100' : 'opacity-0',
                  )}
                >
                  已保存
                </span>
              </div>
              <div className="mt-1 flex items-center gap-1">
                <button
                  type="button"
                  aria-label="减少库存"
                  disabled={stock <= 0}
                  onPointerDown={(event) => event.preventDefault()}
                  onClick={() => bumpStock(-1)}
                  className="miuix-icon-btn h-8 w-8 shrink-0 bg-surface-2 text-ink disabled:opacity-35"
                >
                  <Minus size={15} strokeWidth={2.6} />
                </button>
                <div className="min-w-0 flex-1">
                  {stockDraft === null ? (
                    <button
                      type="button"
                      aria-label={`库存 ${stock}，点击直接修改`}
                      onClick={() => setStockDraft(String(stock))}
                      className={cn(
                        'miuix-press block w-full rounded-lg py-1 text-center text-[17px] font-semibold leading-none tabular-nums underline decoration-ink-3/60 decoration-dotted underline-offset-[5px]',
                        stock === 0
                          ? 'text-danger'
                          : stock <= 3
                            ? 'text-amber-600'
                            : 'text-ink',
                      )}
                    >
                      <span key={stock} className="stock-pop inline-block">
                        {stock}
                      </span>
                    </button>
                  ) : (
                    <input
                      autoFocus
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      enterKeyHint="done"
                      maxLength={6}
                      value={stockDraft}
                      aria-label="库存数量"
                      onChange={(event) =>
                        setStockDraft(event.target.value.replace(/\D+/g, '').slice(0, 6))
                      }
                      onFocus={(event) => event.currentTarget.select()}
                      onBlur={commitStockDraft}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault();
                          event.currentTarget.blur();
                        } else if (event.key === 'Escape') {
                          event.preventDefault();
                          setStockDraft(null);
                        }
                      }}
                      className="mx-auto block w-full max-w-[84px] rounded-lg border border-brand bg-surface px-1 py-1 text-center text-[17px] font-semibold leading-none tabular-nums text-ink outline-none ring-4 ring-brand/15"
                    />
                  )}
                </div>
                <button
                  type="button"
                  aria-label="增加库存"
                  disabled={stock >= MAX_STOCK}
                  onPointerDown={(event) => event.preventDefault()}
                  onClick={() => bumpStock(1)}
                  className="miuix-icon-btn h-8 w-8 shrink-0 bg-surface-2 text-ink disabled:opacity-35"
                >
                  <Plus size={15} strokeWidth={2.6} />
                </button>
              </div>
            </div>
          </div>

          {/* Link */}
          {product.link && (
            <section className="miuix-card p-4">
              <div className="flex items-center gap-1.5 text-brand">
                <Link2 size={15} />
                <h2 className="text-[13px] font-semibold text-ink-2">商品链接</h2>
              </div>
              <p className="mt-2 max-h-32 overflow-y-auto whitespace-pre-wrap break-all text-sm leading-relaxed text-ink-2">
                {product.link}
              </p>
              <button
                type="button"
                onClick={() => void copyToClipboard(product.link!, 'link')}
                className="miuix-btn-primary mt-3 h-11 w-full gap-1.5 text-sm"
              >
                {isCopiedLink ? <Check size={16} /> : <Copy size={16} />}
                {isCopiedLink ? '已复制链接' : '复制链接'}
              </button>
            </section>
          )}

          {/* Comment */}
          {product.comment && (
            <section className="miuix-card p-4">
              <h2 className="text-[13px] font-semibold text-ink-2">备注</h2>
              <p className="mt-2 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-ink">
                {product.comment}
              </p>
            </section>
          )}

          {createdDate && (
            <p className="pt-2 text-center text-xs text-ink-3">收录于 {createdDate}</p>
          )}
        </div>
      </div>

      <AnimatePresence>
        {showImageModal && images.length > 0 && (
          <ImageViewer
            images={images}
            index={safeImageIndex}
            alt={product.brand || '商品图片'}
            onIndexChange={(nextIndex) => {
              setSlideDirection(nextIndex > safeImageIndex ? 1 : -1);
              setCurrentImageIndex(nextIndex);
            }}
            onClose={() => setShowImageModal(false)}
          />
        )}
      </AnimatePresence>
    </motion.div>
  );
}
