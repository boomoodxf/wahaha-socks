import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Pencil, Trash2, Copy, Check, Link2, ImageOff, PackageX } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { useProductStore } from '@/store/useProductStore';
import { Clipboard } from '@capacitor/clipboard';
import { pageTransition, pageVariants } from '@/lib/pageTransition';
import { ImageViewer } from '@/components/ImageViewer';
import { confirmAction } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import { getCrotchLabel, getMaterialLabel } from '@/lib/filters';
import { normalizeStock } from '@/lib/utils';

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
  const { products, deleteProduct } = useProductStore();
  const [isCopiedItem, setIsCopiedItem] = useState(false);
  const [isCopiedLink, setIsCopiedLink] = useState(false);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [slideDirection, setSlideDirection] = useState(1);
  const [showImageModal, setShowImageModal] = useState(false);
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
    }
  }, [product?.id]);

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

  if (!product) {
    return (
      <motion.div
        className="page-shell flex flex-col items-center justify-center gap-3 bg-[#fafafa] px-8 text-center"
        custom={direction}
        variants={pageVariants}
        initial="enter"
        animate="center"
        exit="exit"
        transition={pageTransition}
      >
        <div className="flex h-16 w-16 items-center justify-center rounded-[22px] bg-white text-zinc-300 shadow-[0_8px_24px_-12px_rgba(0,0,0,0.2)] ring-1 ring-zinc-100">
          <PackageX size={26} />
        </div>
        <p className="text-[16px] font-semibold text-zinc-900">商品不存在或已被删除</p>
        <button
          type="button"
          onClick={() => navigate('/', { replace: true })}
          className="mt-2 inline-flex h-10 items-center rounded-full bg-zinc-900 px-5 text-sm font-semibold text-white transition-transform duration-150 active:scale-95"
        >
          返回首页
        </button>
      </motion.div>
    );
  }

  const images = [product.cover_url, product.cover_url_2].filter(Boolean) as string[];
  const safeImageIndex = images.length === 0 ? 0 : currentImageIndex % images.length;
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
    { label: '库存', value: String(stock), alert: stock === 0 },
  ];

  return (
    <motion.div
      className="page-shell flex flex-col bg-[#fafafa]"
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
            className="-ml-2 flex h-10 w-10 items-center justify-center rounded-full text-zinc-900 transition-[background-color,transform] duration-150 active:scale-90 active:bg-zinc-200/70"
          >
            <ArrowLeft size={22} />
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="编辑商品"
              onClick={() => navigate(`/edit/${product.id}`)}
              className="flex h-10 w-10 items-center justify-center rounded-full text-zinc-900 transition-[background-color,transform] duration-150 active:scale-90 active:bg-zinc-200/70"
            >
              <Pencil size={18} />
            </button>
            <button
              type="button"
              aria-label="删除商品"
              onClick={() => void handleDelete()}
              className="-mr-2 flex h-10 w-10 items-center justify-center rounded-full text-zinc-900 transition-[background-color,transform] duration-150 active:scale-90 active:bg-zinc-200/70"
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
            className="gpu-layer relative w-full overflow-hidden rounded-[24px] bg-zinc-200/70"
            style={{ aspectRatio: '3 / 4', maxHeight: '58dvh' }}
          >
            {images.length > 0 ? (
              <AnimatePresence initial={false} custom={slideDirection} mode="sync">
                <motion.img
                  key={images[safeImageIndex]}
                  src={images[safeImageIndex]}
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
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-zinc-400">
                <ImageOff size={26} />
                <span className="text-sm">暂无图片</span>
              </div>
            )}

            {hasMultipleImages && (
              <>
                <span className="pointer-events-none absolute right-3 top-3 rounded-full bg-black/45 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-white">
                  {safeImageIndex + 1}/{images.length}
                </span>
                <div className="pointer-events-none absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/35 px-2.5 py-1.5">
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

            <span className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-black/35 px-2.5 py-1 text-[11px] font-medium text-white/85">
              轻点查看大图
            </span>
          </div>
        </div>

        <div className="space-y-3 px-3 pt-4">
          {/* Title */}
          <div className="px-1.5">
            <div className="flex items-start justify-between gap-3">
              <h1 className="min-w-0 break-words text-[26px] font-bold leading-tight tracking-tight text-zinc-900">
                {product.brand}
              </h1>
              <span className="mt-1 shrink-0 rounded-full bg-zinc-900 px-3 py-1 text-xs font-bold text-white">
                {product.thickness}
              </span>
            </div>
            <div className="mt-2 flex items-center gap-2 text-sm text-zinc-500">
              <span>{product.item_no ? `货号 ${product.item_no}` : '暂无货号'}</span>
              {product.item_no && (
                <button
                  type="button"
                  aria-label="复制品牌与货号"
                  onClick={() => void copyToClipboard(`${product.brand} ${product.item_no}`, 'item')}
                  className="inline-flex h-7 items-center gap-1 rounded-full bg-white px-2.5 text-xs font-medium text-zinc-600 ring-1 ring-zinc-200 transition-[transform,color] duration-150 active:scale-95"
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
                className="min-w-0 rounded-2xl bg-white px-3 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)] ring-1 ring-zinc-100"
              >
                <p className="text-[11px] font-medium text-zinc-400">{spec.label}</p>
                <p
                  className={
                    spec.alert
                      ? 'mt-0.5 truncate text-[15px] font-semibold tabular-nums text-red-500'
                      : 'mt-0.5 truncate text-[15px] font-semibold tabular-nums text-zinc-900'
                  }
                >
                  {spec.value}
                </p>
              </div>
            ))}
          </div>

          {/* Link */}
          {product.link && (
            <section className="rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] ring-1 ring-zinc-100">
              <div className="flex items-center gap-1.5 text-zinc-400">
                <Link2 size={15} />
                <h2 className="text-[13px] font-semibold text-zinc-500">商品链接</h2>
              </div>
              <p className="mt-2 max-h-32 overflow-y-auto whitespace-pre-wrap break-all text-sm leading-relaxed text-zinc-700">
                {product.link}
              </p>
              <button
                type="button"
                onClick={() => void copyToClipboard(product.link!, 'link')}
                className="mt-3 flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-zinc-900 text-sm font-semibold text-white transition-[transform,background-color] duration-150 active:scale-[0.98]"
              >
                {isCopiedLink ? <Check size={16} /> : <Copy size={16} />}
                {isCopiedLink ? '已复制链接' : '复制链接'}
              </button>
            </section>
          )}

          {/* Comment */}
          {product.comment && (
            <section className="rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] ring-1 ring-zinc-100">
              <h2 className="text-[13px] font-semibold text-zinc-500">备注</h2>
              <p className="mt-2 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-zinc-800">
                {product.comment}
              </p>
            </section>
          )}

          {createdDate && (
            <p className="pt-2 text-center text-xs text-zinc-400">收录于 {createdDate}</p>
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
