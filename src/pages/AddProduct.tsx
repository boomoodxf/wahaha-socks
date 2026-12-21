import { useEffect, useState } from 'react';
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

const inputClass =
  'h-12 w-full rounded-xl border border-transparent bg-zinc-50 px-4 text-[15px] text-zinc-900 outline-none transition-[background-color,border-color,box-shadow] duration-150 placeholder:text-zinc-400 focus:border-zinc-900 focus:bg-white focus:ring-4 focus:ring-zinc-900/5';

const labelClass = 'mb-1.5 block px-0.5 text-[13px] font-medium text-zinc-500';

const chipClass = (active: boolean) =>
  cn(
    'flex h-10 items-center justify-center rounded-xl px-4 text-sm font-medium transition-[color,background-color,transform] duration-150 active:scale-[0.96]',
    active ? 'bg-zinc-900 text-white' : 'bg-zinc-100 text-zinc-700',
  );

const cardClass =
  'rounded-[22px] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] ring-1 ring-zinc-100';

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
  const [isSubmitting, setIsSubmitting] = useState(false);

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
    if (routeId) {
      const productToEdit = products.find((p) => String(p.id) === String(routeId));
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

        const images = [productToEdit.cover_url];
        if (productToEdit.cover_url_2) {
          images.push(productToEdit.cover_url_2);
        }
        setImagePreviews(images.filter(Boolean));
      }
    } else {
      // 清空图片预览，避免从编辑页返回时残留数据
      setImagePreviews([]);
    }
  }, [routeId, products, reset]);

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

  const pasteLink = async () => {
    try {
      const { value } = await Clipboard.read();
      if (value) {
        setValue('link', value, { shouldDirty: true });
        toast('已粘贴剪贴板内容');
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
      const coverImage = await compressImageDataUrl(imagePreviews[0]);
      const secondImage = imagePreviews[1] ? await compressImageDataUrl(imagePreviews[1]) : null;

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
        cover_url: coverImage,
        cover_url_2: secondImage,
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
        <div className="relative flex h-14 items-center justify-center">
          <button
            type="button"
            aria-label="返回"
            onClick={() => navigate(-1)}
            className="absolute left-0 -ml-2 flex h-10 w-10 items-center justify-center rounded-full text-zinc-900 transition-[background-color,transform] duration-150 active:scale-90 active:bg-zinc-200/70"
          >
            <ArrowLeft size={22} />
          </button>
          <h1 className="text-[17px] font-bold text-zinc-900">{routeId ? '编辑商品' : '添加商品'}</h1>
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
              <h2 className="text-[13px] font-semibold text-zinc-500">商品图片</h2>
              <span className="text-xs text-zinc-400">
                {imagePreviews.length >= MAX_IMAGES ? '已满 2 张 · 可点右上角删除' : `最多 ${MAX_IMAGES} 张 · 第一张为主图`}
              </span>
            </div>

            {imagePreviews.length > 0 && (
              <div className="grid grid-cols-2 gap-3">
                {imagePreviews.map((image, index) => (
                  <div
                    key={index}
                    className="fade-up relative aspect-[3/4] overflow-hidden rounded-[20px] bg-zinc-200 ring-1 ring-black/5"
                  >
                    <img src={image} alt={`商品图片 ${index + 1}`} className="h-full w-full object-cover" />
                    <span className="absolute left-2 top-2 rounded-full bg-zinc-900/80 px-2.5 py-1 text-[11px] font-semibold text-white">
                      {index === 0 ? '主图' : '副图'}
                    </span>
                    <button
                      type="button"
                      aria-label={`删除第 ${index + 1} 张图片`}
                      onClick={() => removeImage(index)}
                      className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/50 text-white transition-transform duration-150 active:scale-90"
                    >
                      <X size={15} />
                    </button>
                    {index > 0 && (
                      <button
                        type="button"
                        onClick={() => moveImageToFirst(index)}
                        className="absolute inset-x-2 bottom-2 flex h-9 items-center justify-center rounded-full bg-white/95 text-xs font-semibold text-zinc-900 shadow-sm transition-transform duration-150 active:scale-95"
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
                    'flex items-center justify-center gap-2 rounded-2xl bg-white text-sm font-semibold text-zinc-800 shadow-[0_1px_2px_rgba(0,0,0,0.03)] ring-1 ring-zinc-200/80 transition-[transform,background-color] duration-150 active:scale-[0.97] active:bg-zinc-50',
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
                    'flex items-center justify-center gap-2 rounded-2xl bg-white text-sm font-semibold text-zinc-800 shadow-[0_1px_2px_rgba(0,0,0,0.03)] ring-1 ring-zinc-200/80 transition-[transform,background-color] duration-150 active:scale-[0.97] active:bg-zinc-50',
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
            <h2 className="mb-3 text-[13px] font-semibold text-zinc-500">基本信息</h2>
            <div className="space-y-3.5">
              <div>
                <label htmlFor="brand" className={labelClass}>
                  品牌 <span className="text-red-500">*</span>
                </label>
                <input
                  id="brand"
                  {...register('brand')}
                  placeholder="例如：宝娜斯"
                  autoComplete="off"
                  className={cn(
                    inputClass,
                    errors.brand && 'border-red-400 bg-red-50/50 focus:border-red-500 focus:ring-red-500/10',
                  )}
                />
                {errors.brand && <p className="mt-1.5 px-1 text-xs text-red-500">{errors.brand.message}</p>}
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
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-700 transition-[transform,background-color] duration-150 active:scale-95 active:bg-zinc-200 disabled:opacity-35 disabled:active:scale-100"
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
                    className={cn(
                      inputClass,
                      'min-w-0 flex-1 text-center text-[17px] font-semibold tabular-nums',
                      errors.stock && 'border-red-400 bg-red-50/50 focus:border-red-500 focus:ring-red-500/10',
                    )}
                  />
                  <button
                    type="button"
                    aria-label="增加库存"
                    onClick={() => stepStock(1)}
                    disabled={stockCount >= MAX_STOCK}
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-zinc-900 text-white transition-[transform,background-color] duration-150 active:scale-95 active:bg-zinc-700 disabled:opacity-35 disabled:active:scale-100"
                  >
                    <Plus size={18} strokeWidth={2.4} />
                  </button>
                </div>
                {errors.stock ? (
                  <p className="mt-1.5 px-1 text-xs text-red-500">{errors.stock.message}</p>
                ) : (
                  <p className="mt-1.5 px-1 text-xs text-zinc-400">可手动输入数量，或点两侧按钮增减</p>
                )}
              </div>
            </div>
          </section>

          {/* Specs */}
          <section className={cardClass}>
            <h2 className="mb-3 text-[13px] font-semibold text-zinc-500">规格</h2>
            <div className="space-y-5">
              {/* Crotch Type */}
              <div>
                <label className={labelClass}>
                  裆型 <span className="text-red-500">*</span>
                </label>
                <div className="flex flex-wrap gap-2">
                  {crotchOptions.map((opt) => (
                    <button
                      type="button"
                      key={opt.value}
                      aria-pressed={selectedCrotch === opt.value}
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
                  <p className="mt-1.5 px-1 text-xs text-red-500">{errors.crotch_type_select.message}</p>
                )}
              </div>

              {/* Thickness */}
              <div>
                <label className={labelClass}>
                  厚度 <span className="text-red-500">*</span>
                </label>
                <div className="flex flex-wrap gap-2">
                  {thicknessOptions.map((opt) => (
                    <button
                      type="button"
                      key={opt}
                      aria-pressed={selectedThickness === opt}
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
                  <p className="mt-1.5 px-1 text-xs text-red-500">{errors.thickness_select.message}</p>
                )}
              </div>

              {/* Material */}
              <div>
                <label className={labelClass}>
                  材质 <span className="text-red-500">*</span>
                </label>
                <div className="flex flex-wrap gap-2">
                  {materialOptions.map((opt) => (
                    <button
                      type="button"
                      key={opt.value}
                      aria-pressed={selectedMaterial === opt.value}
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
                  <p className="mt-1.5 px-1 text-xs text-red-500">{errors.material_select.message}</p>
                )}
              </div>
            </div>
          </section>

          {/* Extra info */}
          <section className={cardClass}>
            <h2 className="mb-3 text-[13px] font-semibold text-zinc-500">更多信息</h2>
            <div className="space-y-3.5">
              <div>
                <label htmlFor="link" className={labelClass}>
                  商品链接
                </label>
                <div className="flex gap-2">
                  <input
                    id="link"
                    {...register('link')}
                    placeholder="粘贴或输入商品链接"
                    autoComplete="off"
                    className={cn(inputClass, 'min-w-0 flex-1')}
                  />
                  <button
                    type="button"
                    aria-label="粘贴剪贴板内容"
                    onClick={() => void pasteLink()}
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-zinc-900 text-white transition-transform duration-150 active:scale-95"
                  >
                    <ClipboardPaste size={18} />
                  </button>
                </div>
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
        className="shrink-0 border-t border-zinc-200/70 bg-white px-4 pt-3"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 12px)' }}
      >
        <motion.button
          type="submit"
          form="product-form"
          disabled={isSubmitting}
          whileTap={isSubmitting ? undefined : { scale: 0.98 }}
          transition={{ duration: 0.16, ease: EASE }}
          className="flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-zinc-900 text-[16px] font-bold text-white shadow-[0_10px_24px_-10px_rgba(0,0,0,0.5)] transition-opacity duration-150 disabled:opacity-50"
        >
          {isSubmitting && <LoaderCircle size={20} className="animate-spin" />}
          {isSubmitting ? '保存中…' : routeId ? '保存修改' : '保存商品'}
        </motion.button>
      </footer>
    </motion.div>
  );
}
