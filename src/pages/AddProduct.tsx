import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Camera, ImagePlus, X, ClipboardPaste, LoaderCircle, Minus, Plus } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { THICKNESS_OPTIONS, MATERIAL_OPTIONS, CROTCH_TYPE_OPTIONS, Product } from '@/types';
import { useProductStore } from '@/store/useProductStore';
import { Camera as CapacitorCamera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Clipboard } from '@capacitor/clipboard';
import { FilePicker } from '@capawesome/capacitor-file-picker';
import { pageTransition, pageVariants } from '@/lib/pageTransition';
import { cn, MAX_STOCK, normalizeStock } from '@/lib/utils';
import { toast } from '@/lib/toast';
import { requestHomeScrollReset } from '@/lib/homeScroll';
import { getImageDataUrl, saveImage } from '@/lib/imageStore';
import {
  describeCrotchOption,
  describeMaterialOption,
  extractProductInfo,
  fetchImageAsDataUrl,
  fetchProductPage,
  type LinkParseResult,
} from '@/lib/linkParser';

const MAX_IMAGES = 2;
const EASE: [number, number, number, number] = [0.22, 0.61, 0.36, 1];

// Schema Definition
const productSchema = z.object({
  brand: z.string().trim().min(1, '请填写品牌名称'),
  item_no: z.string().optional(),
  crotch_type_select: z.string().min(1, '请选择裆型'),
  crotch_type_custom: z.string().optional(),
  thickness_select: z.string().min(1, '请选择厚度'),
  thickness_custom: z.string().optional(),
  material_select: z.string().min(1, '请选择材质'),
  material_custom: z.string().optional(),
  stock: z
    .string()
    .trim()
    .regex(/^\d{1,6}$/, '请输入 0–999999 的整数'),
  link: z.string().optional(),
  comment: z.string().optional(),
});

type ProductFormValues = z.infer<typeof productSchema>;

const inputClass = 'miuix-input';

const labelClass = 'mb-1.5 block px-0.5 text-[13px] font-medium text-ink-2';

const chipClass = (active: boolean) => cn('miuix-chip', active && 'font-semibold');

const cardClass = 'miuix-card p-4';

export default function AddProduct({ direction }: { direction: 'forward' | 'backward' }) {
  const navigate = useNavigate();
  const { id } = useParams();
  const safeDecode = (value: string) => {
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  };

  const routeId = id ? safeDecode(id) : undefined;
  const { addProduct, updateProduct, products } = useProductStore();
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);
  const imagePreviewsRef = useRef<string[]>([]);
  imagePreviewsRef.current = imagePreviews;
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isParsing, setIsParsing] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    reset,
    setValue,
    formState: { errors },
  } = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      brand: '',
      item_no: '',
      crotch_type_select: '',
      crotch_type_custom: '',
      thickness_select: '10D',
      thickness_custom: '',
      material_select: '',
      material_custom: '',
      stock: '0',
      link: '',
      comment: '',
    },
  });

  useEffect(() => {
    let cancelled = false;
    if (routeId) {
      // Read once for this product id; background updates (e.g. thumbnail
      // generation) must not reset the form while the user is editing.
      const productToEdit = useProductStore
        .getState()
        .products.find((p) => String(p.id) === String(routeId));
      if (productToEdit) {
        const isCustomThickness = !THICKNESS_OPTIONS.includes(productToEdit.thickness || '');
        const isCustomMaterial = !MATERIAL_OPTIONS.some((opt) => opt.value === productToEdit.material);
        const isCustomCrotch = !CROTCH_TYPE_OPTIONS.some((opt) => opt.value === productToEdit.crotch_type);

        reset({
          brand: productToEdit.brand || '',
          item_no: productToEdit.item_no || '',
          crotch_type_select: isCustomCrotch ? 'Other' : productToEdit.crotch_type || '',
          crotch_type_custom: isCustomCrotch ? productToEdit.crotch_type : '',
          thickness_select: isCustomThickness ? 'Other' : productToEdit.thickness || '10D',
          thickness_custom: isCustomThickness ? productToEdit.thickness || '' : '',
          material_select: isCustomMaterial ? 'Other' : productToEdit.material || '',
          material_custom: isCustomMaterial ? productToEdit.material : '',
          stock: String(normalizeStock(productToEdit.stock)),
          link: productToEdit.link || '',
          comment: productToEdit.comment || '',
        });

        // Stored images are blob references; previews edit data URLs.
        const sources = [productToEdit.cover_url, productToEdit.cover_url_2].filter(Boolean) as string[];
        void Promise.all(sources.map((src) => getImageDataUrl(src))).then((resolved) => {
          if (!cancelled) setImagePreviews(resolved.filter(Boolean));
        });
      }
    } else {
      // 清空图片预览，避免从编辑页返回时残留数据
      setImagePreviews([]);
    }
    return () => {
      cancelled = true;
    };
  }, [routeId, reset]);

  const selectedThickness = watch('thickness_select');
  const selectedMaterial = watch('material_select');
  const selectedCrotch = watch('crotch_type_select');
  const stockValue = watch('stock');
  const stockCount = normalizeStock(stockValue);

  const stepStock = (delta: number) => {
    const next = Math.min(MAX_STOCK, Math.max(0, stockCount + delta));
    setValue('stock', String(next), { shouldDirty: true, shouldValidate: true });
  };

  const generateProductId = () => {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  };

  const compressImageDataUrl = (dataUrl: string, maxSide = 1400, quality = 0.72) => {
    return new Promise<string>((resolve) => {
      const img = new Image();
      img.onload = () => {
        const { width, height } = img;
        const ratio = Math.min(1, maxSide / Math.max(width, height));
        const targetWidth = Math.round(width * ratio);
        const targetHeight = Math.round(height * ratio);

        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext('2d');

        if (!ctx) {
          resolve(dataUrl);
          return;
        }

        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  };

  const takePhoto = async () => {
    if (imagePreviews.length >= MAX_IMAGES) {
      toast(`最多添加 ${MAX_IMAGES} 张图片`, 'info');
      return;
    }
    try {
      const image = await CapacitorCamera.getPhoto({
        quality: 72,
        allowEditing: false,
        resultType: CameraResultType.Base64,
        source: CameraSource.Camera,
      });
      if (image.base64String) {
        const base64Image = `data:image/jpeg;base64,${image.base64String}`;
        setImagePreviews((prev) => (prev.length >= MAX_IMAGES ? prev : [...prev, base64Image]));
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!/cancel/i.test(message)) {
        console.error('Camera error:', error);
        toast('打开相机失败，请检查相机权限', 'error');
      }
    }
  };

  const pickImages = async () => {
    const remaining = MAX_IMAGES - imagePreviews.length;
    if (remaining <= 0) {
      toast(`最多添加 ${MAX_IMAGES} 张图片`, 'info');
      return;
    }
    try {
      const result = await FilePicker.pickImages({
        readData: true,
        limit: remaining,
      });

      const newImages = result.files
        .filter((file) => Boolean(file.data))
        .map((file) => `data:${file.mimeType || 'image/jpeg'};base64,${file.data}`);

      if (newImages.length > 0) {
        setImagePreviews((prev) => [...prev, ...newImages].slice(0, MAX_IMAGES));
        if (result.files.length > remaining) {
          toast(`最多保留 ${MAX_IMAGES} 张图片，已自动截取前 ${remaining} 张`, 'info');
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!/cancel/i.test(message)) {
        console.error('Android gallery error:', error);
        toast('选择图片失败，请检查相册权限', 'error');
      }
    }
  };

  const removeImage = (index: number) => {
    setImagePreviews((prev) => prev.filter((_, i) => i !== index));
  };

  // 将指定图片移动到第一张，成为主图
  const moveImageToFirst = (index: number) => {
    if (index <= 0) return;
    setImagePreviews((prev) => {
      const items = [...prev];
      const [img] = items.splice(index, 1);
      items.unshift(img);
      return items;
    });
    toast('已设为主图', 'info');
  };

  // 把解析结果写入表单，返回实际填入的字段说明（用于 toast 提示）
  const applyParsedInfo = (info: LinkParseResult): string[] => {
    const filled: string[] = [];

    if (info.brand) {
      setValue('brand', info.brand, { shouldDirty: true, shouldValidate: true });
      filled.push(info.brand);
    }

    if (info.thickness) {
      const isKnown = THICKNESS_OPTIONS.includes(info.thickness);
      setValue('thickness_select', isKnown ? info.thickness : 'Other', { shouldDirty: true, shouldValidate: true });
      setValue('thickness_custom', isKnown ? '' : info.thickness, { shouldDirty: true, shouldValidate: true });
      filled.push(info.thickness);
    }

    if (info.item_no) {
      setValue('item_no', info.item_no, { shouldDirty: true, shouldValidate: true });
      filled.push(info.item_no);
    }

    if (info.material) {
      const isKnown = MATERIAL_OPTIONS.some((opt) => opt.value === info.material);
      setValue('material_select', isKnown ? info.material : 'Other', { shouldDirty: true, shouldValidate: true });
      setValue('material_custom', isKnown ? '' : describeMaterialOption(info.material), {
        shouldDirty: true,
        shouldValidate: true,
      });
      filled.push(describeMaterialOption(info.material));
    }

    if (info.crotch_type) {
      const isKnown = CROTCH_TYPE_OPTIONS.some((opt) => opt.value === info.crotch_type);
      setValue('crotch_type_select', isKnown ? info.crotch_type : 'Other', { shouldDirty: true, shouldValidate: true });
      setValue('crotch_type_custom', isKnown ? '' : describeCrotchOption(info.crotch_type), {
        shouldDirty: true,
        shouldValidate: true,
      });
      filled.push(describeCrotchOption(info.crotch_type));
    }

    return filled;
  };

  // 解析分享文案 / 链接文本；需要时抓取一次商品页，补全文字信息并尝试取主图
  const parseAndFill = async (raw: string) => {
    const knownBrands = Array.from(new Set(products.map((p) => p.brand).filter(Boolean)));
    const info = extractProductInfo(raw, knownBrands);
    setValue('link', info.url || raw.trim(), { shouldDirty: true });

    let filled = applyParsedInfo(info);
    let imageAdded = false;
    const needText = filled.length === 0;
    const needImage = imagePreviewsRef.current.length === 0;

    if (info.url && (needText || needImage)) {
      setIsParsing(true);
      try {
        const page = await fetchProductPage(info.url);
        if (page) {
          if (needText && page.text) {
            filled = applyParsedInfo(extractProductInfo(page.text, knownBrands));
          }
          if (needImage && imagePreviewsRef.current.length === 0) {
            for (const imageUrl of page.images.slice(0, 4)) {
              const dataUrl = await fetchImageAsDataUrl(imageUrl, info.url);
              if (dataUrl && imagePreviewsRef.current.length === 0) {
                setImagePreviews([dataUrl]);
                imageAdded = true;
                break;
              }
            }
          }
        }
      } finally {
        setIsParsing(false);
      }
    }

    if (filled.length > 0) {
      toast(`已填入：${filled.join(' · ')}${imageAdded ? ' +主图' : ''}`);
    } else if (imageAdded) {
      toast('已自动添加商品主图，其他信息请手动补充');
    } else {
      toast('已填入链接，未识别到品牌/厚度/货号，请手动补充', 'info');
    }
  };

  const pasteLink = async () => {
    try {
      const { value } = await Clipboard.read();
      if (value) {
        await parseAndFill(value);
      } else {
        toast('剪贴板是空的', 'info');
      }
    } catch (error) {
      console.error('Failed to paste', error);
      toast('无法读取剪贴板，请长按输入框手动粘贴', 'error');
    }
  };

  const onSubmit = async (data: ProductFormValues) => {
    if (imagePreviews.length === 0) {
      toast('请先添加至少一张商品图片', 'error');
      return;
    }

    setIsSubmitting(true);

    try {
      const storeImage = async (dataUrl: string) => {
        const compressed = await compressImageDataUrl(dataUrl);
        try {
          const full = await saveImage(compressed);
          // Grid cards and the quick view only need a small variant; keep the
          // 1400px original for detail pages and the full-screen viewer.
          const thumbData = await compressImageDataUrl(dataUrl, 480, 0.7);
          const thumb = await saveImage(thumbData).catch(() => null);
          return { full, thumb };
        } catch (error) {
          // Fall back to the inline data URL if blob storage is unavailable.
          console.warn('Failed to store image as blob, keeping inline:', error);
          return { full: compressed, thumb: null };
        }
      };

      const coverImage = await storeImage(imagePreviews[0]);
      const secondImage = imagePreviews[1] ? await storeImage(imagePreviews[1]) : null;

      const productData: Product = {
        id: routeId || generateProductId(),
        created_at: routeId
          ? products.find((p) => String(p.id) === String(routeId))?.created_at || new Date().toISOString()
          : new Date().toISOString(),
        brand: data.brand.trim(),
        item_no: data.item_no?.trim() || null,
        crotch_type: data.crotch_type_select === 'Other' ? data.crotch_type_custom?.trim() || 'Other' : data.crotch_type_select,
        thickness: data.thickness_select === 'Other' ? data.thickness_custom?.trim() || 'Other' : data.thickness_select,
        material: data.material_select === 'Other' ? data.material_custom?.trim() || 'Other' : data.material_select,
        cover_url: coverImage.full,
        cover_url_2: secondImage?.full ?? null,
        thumb_url: coverImage.thumb,
        thumb_url_2: secondImage?.thumb ?? null,
        stock: normalizeStock(data.stock),
        link: data.link?.trim() || null,
        comment: data.comment?.trim() || null,
      };

      if (routeId) {
        updateProduct(productData);
        // 使用 -1 返回到详情页，因为路由是：首页 → 详情页 → 编辑页
        // 返回一次就回到详情页，再返回一次就到首页
        navigate(-1);
        toast('已保存修改');
      } else {
        addProduct(productData);
        requestHomeScrollReset();
        navigate('/', { replace: true });
        toast('商品已添加');
      }
    } catch (error) {
      console.error('Save product failed:', error);
      toast('保存失败，请减少图片数量或选择更小图片后重试', 'error');
      setIsSubmitting(false);
    }
  };

  const crotchOptions = [...CROTCH_TYPE_OPTIONS, { label: '其他', value: 'Other' }];
  const thicknessOptions = [...THICKNESS_OPTIONS, 'Other'];
  const materialOptions = [...MATERIAL_OPTIONS, { label: '其他', value: 'Other' }];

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
        <div className="relative flex h-14 items-center justify-center">
          <button
            type="button"
            aria-label="返回"
            onClick={() => navigate(-1)}
            className="miuix-icon-btn absolute left-0 -ml-2 h-10 w-10"
          >
            <ArrowLeft size={22} />
          </button>
          <h1 className="text-[17px] font-bold text-ink">{routeId ? '编辑商品' : '添加商品'}</h1>
        </div>
      </header>

      <main className="scroll-area min-h-0 flex-1 overflow-y-auto px-4 pb-8">
        <form
          id="product-form"
          noValidate
          onSubmit={handleSubmit(onSubmit, () => toast('请完善标红的必填信息', 'error'))}
          className="mx-auto max-w-lg space-y-5 pt-1"
        >
          {/* Images */}
          <section>
            <div className="mb-2 flex items-center justify-between px-1">
              <h2 className="text-[13px] font-semibold text-ink-2">商品图片</h2>
              <span className="text-xs text-ink-3">
                {imagePreviews.length >= MAX_IMAGES ? '已满 2 张 · 可点右上角删除' : `最多 ${MAX_IMAGES} 张 · 第一张为主图`}
              </span>
            </div>

            {imagePreviews.length > 0 && (
              <div className="grid grid-cols-2 gap-3">
                {imagePreviews.map((image, index) => (
                  <div
                    key={index}
                    className="fade-up relative aspect-[3/4] overflow-hidden rounded-card bg-surface-2 border border-black/[0.06]"
                  >
                    <img src={image} alt={`商品图片 ${index + 1}`} className="h-full w-full object-cover" />
                    <span className="absolute left-2 top-2 rounded-full bg-ink/70 px-2.5 py-1 text-[11px] font-semibold text-white">
                      {index === 0 ? '主图' : '副图'}
                    </span>
                    <button
                      type="button"
                      aria-label={`删除第 ${index + 1} 张图片`}
                      onClick={() => removeImage(index)}
                      className="miuix-icon-btn absolute right-2 top-2 h-8 w-8 bg-ink/50 text-white"
                    >
                      <X size={15} />
                    </button>
                    {index > 0 && (
                      <button
                        type="button"
                        onClick={() => moveImageToFirst(index)}
                        className="miuix-press absolute inset-x-2 bottom-2 flex h-9 items-center justify-center rounded-full bg-surface/95 text-xs font-semibold text-brand-dark shadow-sm"
                      >
                        设为主图
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {imagePreviews.length < MAX_IMAGES && (
              <div className={cn('grid grid-cols-2 gap-3', imagePreviews.length > 0 && 'mt-3')}>
                <button
                  type="button"
                  onClick={() => void takePhoto()}
                  className={cn(
                    'miuix-btn-soft gap-2 text-sm',
                    imagePreviews.length === 0 ? 'h-16' : 'h-[52px]',
                  )}
                >
                  <Camera size={18} />
                  拍照
                </button>
                <button
                  type="button"
                  onClick={() => void pickImages()}
                  className={cn(
                    'miuix-btn-soft gap-2 text-sm',
                    imagePreviews.length === 0 ? 'h-16' : 'h-[52px]',
                  )}
                >
                  <ImagePlus size={18} />
                  从相册选择
                </button>
              </div>
            )}
          </section>

          {/* Basic info */}
          <section className={cardClass}>
            <h2 className="mb-3 text-[13px] font-semibold text-ink-2">基本信息</h2>
            <div className="space-y-3.5">
              <div>
                <label htmlFor="brand" className={labelClass}>
                  品牌 <span className="text-danger">*</span>
                </label>
                <input
                  id="brand"
                  {...register('brand')}
                  placeholder="例如：宝娜斯"
                  autoComplete="off"
                  data-invalid={!!errors.brand}
                  className={inputClass}
                />
                {errors.brand && <p className="mt-1.5 px-1 text-xs text-danger">{errors.brand.message}</p>}
              </div>
              <div>
                <label htmlFor="item_no" className={labelClass}>
                  货号
                </label>
                <input
                  id="item_no"
                  {...register('item_no')}
                  placeholder="例如：8080"
                  autoComplete="off"
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="stock" className={labelClass}>
                  库存
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="减少库存"
                    onClick={() => stepStock(-1)}
                    disabled={stockCount <= 0}
                    className="miuix-btn-soft h-12 w-12 shrink-0 disabled:opacity-35"
                  >
                    <Minus size={18} strokeWidth={2.4} />
                  </button>
                  <input
                    id="stock"
                    {...register('stock')}
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={6}
                    autoComplete="off"
                    placeholder="0"
                    onFocus={(event) => event.currentTarget.select()}
                    data-invalid={!!errors.stock}
                    className={cn(inputClass, 'min-w-0 flex-1 text-center text-[17px] font-semibold tabular-nums')}
                  />
                  <button
                    type="button"
                    aria-label="增加库存"
                    onClick={() => stepStock(1)}
                    disabled={stockCount >= MAX_STOCK}
                    className="miuix-btn-primary h-12 w-12 shrink-0 disabled:opacity-35"
                  >
                    <Plus size={18} strokeWidth={2.4} />
                  </button>
                </div>
                {errors.stock ? (
                  <p className="mt-1.5 px-1 text-xs text-danger">{errors.stock.message}</p>
                ) : (
                  <p className="mt-1.5 px-1 text-xs text-ink-3">可手动输入数量，或点两侧按钮增减</p>
                )}
              </div>
            </div>
          </section>

          {/* Specs */}
          <section className={cardClass}>
            <h2 className="mb-3 text-[13px] font-semibold text-ink-2">规格</h2>
            <div className="space-y-5">
              {/* Crotch Type */}
              <div>
                <label className={labelClass}>
                  裆型 <span className="text-danger">*</span>
                </label>
                <div className="flex flex-wrap gap-2">
                  {crotchOptions.map((opt) => (
                    <button
                      type="button"
                      key={opt.value}
                      aria-pressed={selectedCrotch === opt.value}
                      data-active={selectedCrotch === opt.value}
                      onClick={() => setValue('crotch_type_select', opt.value, { shouldValidate: true })}
                      className={chipClass(selectedCrotch === opt.value)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <AnimatePresence initial={false}>
                  {selectedCrotch === 'Other' && (
                    <motion.div
                      key="custom-crotch"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.22, ease: EASE }}
                      className="overflow-hidden"
                    >
                      <div className="pt-2.5">
                        <input
                          {...register('crotch_type_custom')}
                          placeholder="输入自定义裆型"
                          autoComplete="off"
                          className={inputClass}
                        />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
                {errors.crotch_type_select && (
                  <p className="mt-1.5 px-1 text-xs text-danger">{errors.crotch_type_select.message}</p>
                )}
              </div>

              {/* Thickness */}
              <div>
                <label className={labelClass}>
                  厚度 <span className="text-danger">*</span>
                </label>
                <div className="flex flex-wrap gap-2">
                  {thicknessOptions.map((opt) => (
                    <button
                      type="button"
                      key={opt}
                      aria-pressed={selectedThickness === opt}
                      data-active={selectedThickness === opt}
                      onClick={() => setValue('thickness_select', opt, { shouldValidate: true })}
                      className={cn(chipClass(selectedThickness === opt), 'min-w-[64px]')}
                    >
                      {opt === 'Other' ? '其他' : opt}
                    </button>
                  ))}
                </div>
                <AnimatePresence initial={false}>
                  {selectedThickness === 'Other' && (
                    <motion.div
                      key="custom-thickness"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.22, ease: EASE }}
                      className="overflow-hidden"
                    >
                      <div className="pt-2.5">
                        <input
                          {...register('thickness_custom')}
                          placeholder="输入自定义厚度（例如：80D）"
                          autoComplete="off"
                          className={inputClass}
                        />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
                {errors.thickness_select && (
                  <p className="mt-1.5 px-1 text-xs text-danger">{errors.thickness_select.message}</p>
                )}
              </div>

              {/* Material */}
              <div>
                <label className={labelClass}>
                  材质 <span className="text-danger">*</span>
                </label>
                <div className="flex flex-wrap gap-2">
                  {materialOptions.map((opt) => (
                    <button
                      type="button"
                      key={opt.value}
                      aria-pressed={selectedMaterial === opt.value}
                      data-active={selectedMaterial === opt.value}
                      onClick={() => setValue('material_select', opt.value, { shouldValidate: true })}
                      className={chipClass(selectedMaterial === opt.value)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <AnimatePresence initial={false}>
                  {selectedMaterial === 'Other' && (
                    <motion.div
                      key="custom-material"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.22, ease: EASE }}
                      className="overflow-hidden"
                    >
                      <div className="pt-2.5">
                        <input
                          {...register('material_custom')}
                          placeholder="输入自定义材质"
                          autoComplete="off"
                          className={inputClass}
                        />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
                {errors.material_select && (
                  <p className="mt-1.5 px-1 text-xs text-danger">{errors.material_select.message}</p>
                )}
              </div>
            </div>
          </section>

          {/* Extra info */}
          <section className={cardClass}>
            <h2 className="mb-3 text-[13px] font-semibold text-ink-2">更多信息</h2>
            <div className="space-y-3.5">
              <div>
                <label htmlFor="link" className={labelClass}>
                  商品链接
                </label>
                <div className="flex gap-2">
                  <input
                    id="link"
                    {...register('link')}
                    onPaste={(event) => {
                      const text = event.clipboardData.getData('text');
                      if (!text.trim()) return;
                      event.preventDefault();
                      void parseAndFill(text);
                    }}
                    placeholder="粘贴分享文案或链接，自动识别品牌 / D 数 / 货号"
                    autoComplete="off"
                    className={cn(inputClass, 'min-w-0 flex-1')}
                  />
                  <button
                    type="button"
                    aria-label="粘贴剪贴板内容"
                    disabled={isParsing}
                    onClick={() => void pasteLink()}
                    className="miuix-btn-primary h-12 w-12 shrink-0 disabled:opacity-50"
                  >
                    {isParsing ? <LoaderCircle size={18} className="animate-spin" /> : <ClipboardPaste size={18} />}
                  </button>
                </div>
                <p className="mt-1.5 px-1 text-xs text-ink-3">支持淘宝 / 京东等分享文案，自动填入识别到的信息</p>
              </div>
              <div>
                <label htmlFor="comment" className={labelClass}>
                  备注 / 评价
                </label>
                <textarea
                  id="comment"
                  {...register('comment')}
                  rows={3}
                  placeholder="写下穿着感受、购买渠道…"
                  className={cn(inputClass, 'h-auto resize-none py-3 leading-relaxed')}
                />
              </div>
            </div>
          </section>
        </form>
      </main>

      <footer
        className="shrink-0 border-t border-black/[0.06] bg-surface px-4 pt-3"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 12px)' }}
      >
        <motion.button
          type="submit"
          form="product-form"
          disabled={isSubmitting}
          transition={{ duration: 0.16, ease: EASE }}
          className="miuix-btn-primary h-[52px] w-full gap-2 text-[16px] disabled:opacity-50"
        >
          {isSubmitting && <LoaderCircle size={20} className="animate-spin" />}
          {isSubmitting ? '保存中…' : routeId ? '保存修改' : '保存商品'}
        </motion.button>
      </footer>
    </motion.div>
  );
}
