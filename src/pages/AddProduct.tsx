import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Camera, Upload, X, Copy, Check, LoaderCircle } from 'lucide-react';
import { motion, AnimatePresence, Reorder } from 'framer-motion';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { THICKNESS_OPTIONS, MATERIAL_OPTIONS, CROTCH_TYPE_OPTIONS, Product } from '@/types';
import { useProductStore } from '@/store/useProductStore';
import { Camera as CapacitorCamera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Clipboard } from '@capacitor/clipboard';
import { FilePicker } from '@capawesome/capacitor-file-picker';
import { pageTransition, pageVariants } from '@/lib/pageTransition';

// Schema Definition
const productSchema = z.object({
  brand: z.string().min(1, '品牌不能为空'),
  item_no: z.string().optional(),
  crotch_type_select: z.string().min(1, '请选择裆型'),
  crotch_type_custom: z.string().optional(),
  thickness_select: z.string().min(1, '请选择厚度'),
  thickness_custom: z.string().optional(),
  material_select: z.string().min(1, '请选择材质'),
  material_custom: z.string().optional(),
  link: z.string().optional(),
  comment: z.string().optional(),
});

type ProductFormValues = z.infer<typeof productSchema>;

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
  // 新增：点击图片显示“设为主图”按钮的控制状态
  const [showMainButtonIndex, setShowMainButtonIndex] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCopied, setIsCopied] = useState(false);

  const { register, handleSubmit, watch, reset, getValues, formState: { errors } } = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      thickness_select: '10D', // Default
    }
  });

  useEffect(() => {
    if (routeId) {
        const productToEdit = products.find((p) => String(p.id) === String(routeId));
        if (productToEdit) {
            const isCustomThickness = !THICKNESS_OPTIONS.includes(productToEdit.thickness || '');
            const isCustomMaterial = !MATERIAL_OPTIONS.some(opt => opt.value === productToEdit.material);
            const isCustomCrotch = !CROTCH_TYPE_OPTIONS.some(opt => opt.value === productToEdit.crotch_type);

            reset({
                brand: productToEdit.brand || '',
                item_no: productToEdit.item_no || '',
                crotch_type_select: isCustomCrotch ? 'Other' : productToEdit.crotch_type || '',
                crotch_type_custom: isCustomCrotch ? productToEdit.crotch_type : '',
                thickness_select: isCustomThickness ? 'Other' : productToEdit.thickness || '10D',
                thickness_custom: isCustomThickness ? productToEdit.thickness || '' : '',
                material_select: isCustomMaterial ? 'Other' : productToEdit.material || '',
                material_custom: isCustomMaterial ? productToEdit.material : '',
                link: productToEdit.link || '',
                comment: productToEdit.comment || ''
            });

            const images = [productToEdit.cover_url];
            if (productToEdit.cover_url_2) {
                images.push(productToEdit.cover_url_2);
            }
            setImagePreviews(images);
        }
    } else {
        // 清空表单和图片预览，避免从编辑页返回时残留数据
        setImagePreviews([]);
    }
  }, [routeId, products, reset]);

  const selectedThickness = watch('thickness_select');
  const selectedMaterial = watch('material_select');
  const selectedCrotch = watch('crotch_type_select');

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
    try {
      const image = await CapacitorCamera.getPhoto({
        quality: 70,
        allowEditing: false,
        resultType: CameraResultType.Base64,
        source: CameraSource.Camera
      });
      if (image.base64String) {
          const base64Image = `data:image/jpeg;base64,${image.base64String}`;
          setImagePreviews(prev => [...prev, base64Image]);
      }
    } catch (error) {
        console.error('Camera error:', error);
    }
  };

  const pickImages = async () => {
    try {
      const result = await FilePicker.pickImages({
        readData: true,
        limit: 0,
      });

      const newImages = result.files
        .filter((file) => Boolean(file.data))
        .map((file) => `data:${file.mimeType || 'image/jpeg'};base64,${file.data}`);

      if (newImages.length > 0) {
        setImagePreviews((prev) => [...prev, ...newImages]);
      }
    } catch (error) {
      console.error('Android gallery error:', error);
    }
  };

  const removeImage = (index: number) => {
    setImagePreviews(prev => prev.filter((_, i) => i !== index));
  };

  // 将指定图片移动到第一张，成为主图
  const moveImageToFirst = (index: number) => {
    if (index <= 0) return;
    setImagePreviews(prev => {
      const items = [...prev];
      const [img] = items.splice(index, 1);
      items.unshift(img);
      return items;
    });
    setShowMainButtonIndex(null);
  };


  const copyLink = async () => {
    const linkText = getValues('link');
    if (!linkText) return;

    try {
        await Clipboard.write({
            string: linkText
        });
        setIsCopied(true);
        setTimeout(() => setIsCopied(false), 2000);
    } catch (err) {
        console.error('Failed to copy', err);
    }
  };

  const onSubmit = async (data: ProductFormValues) => {
    if (imagePreviews.length === 0) {
      alert('请上传至少一张封面图片');
      return;
    }

    setIsSubmitting(true);

    try {
      const coverImage = await compressImageDataUrl(imagePreviews[0]);
      const secondImage = imagePreviews[1] ? await compressImageDataUrl(imagePreviews[1]) : null;

      const productData: Product = {
        id: routeId || generateProductId(),
        created_at: routeId ? (products.find((p) => String(p.id) === String(routeId))?.created_at || new Date().toISOString()) : new Date().toISOString(),
        brand: data.brand,
        item_no: data.item_no || null,
        crotch_type: data.crotch_type_select === 'Other' ? (data.crotch_type_custom || 'Other') : data.crotch_type_select,
        thickness: data.thickness_select === 'Other' ? (data.thickness_custom || 'Other') : data.thickness_select,
        material: data.material_select === 'Other' ? (data.material_custom || 'Other') : data.material_select,
        cover_url: coverImage,
        cover_url_2: secondImage,
        link: data.link || null,
        comment: data.comment || null,
      };

      if (routeId) {
        updateProduct(productData);
        // 使用 -1 返回到详情页，因为路由是：首页 → 详情页 → 编辑页
        // 返回一次就回到详情页，再返回一次就到首页
        navigate(-1);
      } else {
        addProduct(productData);
        navigate('/', { replace: true });
      }
    } catch (error) {
      console.error('Save product failed:', error);
      alert('保存失败，请减少图片数量或选择更小图片后重试');
      setIsSubmitting(false);
    }
  };

  return (
    <motion.div
      className="page-shell bg-gray-50 flex flex-col"
      custom={direction}
      variants={pageVariants}
      initial="enter"
      animate="center"
      exit="exit"
      transition={pageTransition}
    >
      <header
        className="fixed top-0 left-0 right-0 bg-white/95 backdrop-blur-sm border-b shadow-sm z-50 flex items-center px-4"
        style={{ paddingTop: 'max(env(safe-area-inset-top), 35px)', paddingBottom: '1rem' }}
      >
          <button type="button" aria-label="返回" onClick={() => navigate(-1)} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 active:scale-90 transition-[background-color,transform]">
            <ArrowLeft />
          </button>
          <h1 className="flex-1 text-lg font-bold text-center pr-8">{routeId ? '编辑商品' : '添加新商品'}</h1>
        </header>

        <main
          className="scroll-area flex-1 overflow-y-auto p-4 pb-32"
          style={{ paddingTop: 'calc(max(env(safe-area-inset-top), 35px) + 76px)' }}
        >
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">

          {/* Image Upload Section */}
          <div className="space-y-2 max-w-2xl mx-auto">
            <label className="block text-sm font-medium text-gray-700">
              包装封面 {imagePreviews.length > 0 && <span className="text-xs text-gray-500">(第一张为主图，拖动调整顺序)</span>}
            </label>

            {/* Image Grid */}
            <Reorder.Group
              axis="x"
              values={imagePreviews}
              onReorder={setImagePreviews}
              className="grid grid-cols-2 gap-3"
              as="div"
            >
              {imagePreviews.map((image, index) => (
                <Reorder.Item
                  key={image}
                  value={image}
                  className="relative aspect-[3/4] bg-gray-200 rounded-xl overflow-hidden border-2 border-gray-300"
                  dragListener={false}
                  as="div"
                >
              <motion.div
                    className="w-full h-full"
                    drag
                    dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
                    dragElastic={0.1}
                    whileTap={{ scale: 0.98 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowMainButtonIndex((prev) => (prev === index ? null : index));
                    }}
                  >
                    <img src={image} alt={`Preview ${index + 1}`} className="w-full h-full object-cover" />
                    {index === 0 && (
                      <div className="absolute top-2 left-2 bg-blue-500 text-white text-xs px-2 py-1 rounded-full font-medium">
                        主图
                      </div>
                    )}
                    {showMainButtonIndex === index && (
                      <div className="absolute bottom-0 left-0 right-0 bg-white/90 p-2 flex justify-center">
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); moveImageToFirst(index); }}
                          className="px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
                        >
                          设为主图
                        </button>
                      </div>
                    )}
                    
                    <button
                      type="button"
                      onClick={() => removeImage(index)}
                      className="absolute top-2 right-2 p-1 bg-black/50 text-white rounded-full hover:bg-black/70 z-10"
                    >
                      <X size={16} />
                    </button>
                  </motion.div>
                </Reorder.Item>
              ))}

            {/* Add Button */}
              <div className="relative col-span-2 min-h-[144px] bg-gray-200 rounded-xl overflow-hidden border-2 border-dashed border-gray-300 flex flex-col items-center justify-center group">
                <div className="text-center space-y-4">
                  <div className="flex justify-center gap-4">
                     <button
                        type="button"
                        onClick={takePhoto}
                        className="flex flex-col items-center gap-2 p-4 bg-white rounded-lg shadow-sm hover:bg-gray-50 transition"
                     >
                        <Camera className="w-8 h-8 text-blue-500" />
                        <span className="text-xs text-gray-500">拍照</span>
                     </button>
                     <button
                        type="button"
                        onClick={pickImages}
                        className="flex flex-col items-center gap-2 p-4 bg-white rounded-lg shadow-sm hover:bg-gray-50 transition"
                     >
                        <Upload className="w-8 h-8 text-green-500" />
                        <span className="text-xs text-gray-500">相册</span>
                     </button>
                  </div>
                  <p className="text-xs text-gray-400">添加图片</p>
                </div>
              </div>
            </Reorder.Group>
          </div>

          <div className="max-w-lg mx-auto space-y-6">

          {/* Brand */}
          <div className="space-y-1">
            <label className="text-sm font-medium">品牌</label>
            <input 
              {...register('brand')}
              className="w-full p-3 rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-black"
              placeholder="例如: 宝娜斯"
            />
            {errors.brand && <p className="text-red-500 text-xs">{errors.brand.message}</p>}
          </div>

          {/* Item No */}
          <div className="space-y-1">
            <label className="text-sm font-medium">货号</label>
            <input 
              {...register('item_no')}
              className="w-full p-3 rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-black"
              placeholder="例如: 8080"
            />
          </div>

          {/* Crotch Type */}
          <div className="space-y-1">
            <label className="text-sm font-medium">裆型</label>
            <div className="flex flex-wrap gap-2">
                {[...CROTCH_TYPE_OPTIONS, { label: '其他', value: 'Other' }].map(opt => (
                    <label key={opt.value} className="cursor-pointer">
                        <input 
                            type="radio" 
                            value={opt.value} 
                            {...register('crotch_type_select')}
                            className="hidden peer"
                        />
                        <span className="px-3 py-2 rounded-lg border bg-white text-sm text-gray-600 peer-checked:bg-black peer-checked:text-white peer-checked:border-black transition-[color,background-color,border-color,transform] duration-200 active:scale-95 block">
                            {opt.label}
                        </span>
                    </label>
                ))}
            </div>
            <AnimatePresence initial={false}>
              {selectedCrotch === 'Other' && (
                <motion.div
                  key="custom-crotch"
                  initial={{ height: 0, opacity: 0, y: -6 }}
                  animate={{ height: 'auto', opacity: 1, y: 0 }}
                  exit={{ height: 0, opacity: 0, y: -6 }}
                  transition={{ duration: 0.22, ease: [0.22, 0.61, 0.36, 1] }}
                  className="overflow-hidden"
                >
                  <input
                    {...register('crotch_type_custom')}
                    className="w-full mt-2 p-3 rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-black"
                    placeholder="输入自定义裆型"
                  />
                </motion.div>
              )}
            </AnimatePresence>
            {errors.crotch_type_select && <p className="text-red-500 text-xs">{errors.crotch_type_select.message}</p>}
          </div>

          {/* Thickness */}
          <div className="space-y-1">
            <label className="text-sm font-medium">厚度</label>
            <div className="grid grid-cols-3 gap-2">
                {[...THICKNESS_OPTIONS, 'Other'].map(opt => (
                     <label key={opt} className="cursor-pointer">
                        <input 
                            type="radio" 
                            value={opt} 
                            {...register('thickness_select')}
                            className="hidden peer"
                        />
                        <span className="px-3 py-2 rounded-lg border bg-white text-sm text-gray-600 peer-checked:bg-black peer-checked:text-white peer-checked:border-black transition-[color,background-color,border-color,transform] duration-200 active:scale-95 block text-center">
                            {opt === 'Other' ? '其他' : opt}
                        </span>
                    </label>
                ))}
            </div>
            
            <AnimatePresence initial={false}>
              {selectedThickness === 'Other' && (
                <motion.div
                  key="custom-thickness"
                  initial={{ height: 0, opacity: 0, y: -6 }}
                  animate={{ height: 'auto', opacity: 1, y: 0 }}
                  exit={{ height: 0, opacity: 0, y: -6 }}
                  transition={{ duration: 0.22, ease: [0.22, 0.61, 0.36, 1] }}
                  className="overflow-hidden"
                >
                  <input
                    {...register('thickness_custom')}
                    className="w-full mt-2 p-3 rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-black"
                    placeholder="输入自定义厚度 (例如: 80D)"
                  />
                </motion.div>
              )}
            </AnimatePresence>
             {errors.thickness_select && <p className="text-red-500 text-xs">{errors.thickness_select.message}</p>}
          </div>

          {/* Material */}
          <div className="space-y-1">
            <label className="text-sm font-medium">材质</label>
            <div className="flex flex-wrap gap-2">
                {[...MATERIAL_OPTIONS, { label: '其他', value: 'Other' }].map(opt => (
                    <label key={opt.value} className="cursor-pointer">
                        <input 
                            type="radio" 
                            value={opt.value} 
                            {...register('material_select')}
                            className="hidden peer"
                        />
                        <span className="px-3 py-2 rounded-lg border bg-white text-sm text-gray-600 peer-checked:bg-black peer-checked:text-white peer-checked:border-black transition-[color,background-color,border-color,transform] duration-200 active:scale-95 block">
                            {opt.label}
                        </span>
                    </label>
                ))}
            </div>
            <AnimatePresence initial={false}>
              {selectedMaterial === 'Other' && (
                <motion.div
                  key="custom-material"
                  initial={{ height: 0, opacity: 0, y: -6 }}
                  animate={{ height: 'auto', opacity: 1, y: 0 }}
                  exit={{ height: 0, opacity: 0, y: -6 }}
                  transition={{ duration: 0.22, ease: [0.22, 0.61, 0.36, 1] }}
                  className="overflow-hidden"
                >
                  <input
                    {...register('material_custom')}
                    className="w-full mt-2 p-3 rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-black"
                    placeholder="输入自定义材质"
                  />
                </motion.div>
              )}
            </AnimatePresence>
            {errors.material_select && <p className="text-red-500 text-xs">{errors.material_select.message}</p>}
          </div>

          {/* Link */}
          <div className="space-y-1">
            <label className="text-sm font-medium">商品链接</label>
            <div className="flex gap-2">
                <input 
                  {...register('link')}
                  className="flex-1 p-3 rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-black"
                  placeholder="输入链接或文字..."
                />
                <button 
                  type="button" 
                  onClick={copyLink}
                  className="p-3 bg-gray-100 rounded-lg hover:bg-gray-200 active:bg-gray-300 transition-colors"
                  title="复制内容"
                >
                    {isCopied ? <Check size={20} className="text-green-600" /> : <Copy size={20} />}
                </button>
            </div>
            {errors.link && <p className="text-red-500 text-xs">{errors.link.message}</p>}
          </div>

          {/* Comment */}
          <div className="space-y-1">
            <label className="text-sm font-medium">备注/评价</label>
            <textarea 
              {...register('comment')}
              rows={3}
              className="w-full p-3 rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-black"
              placeholder="写下你的评价..."
            />
          </div>

          {/* Fixed Bottom Action Bar */}
          <div className="shrink-0 p-4">
            <motion.button
              type="submit"
              disabled={isSubmitting}
              whileTap={isSubmitting ? undefined : { scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              className="w-full bg-black text-white py-4 rounded-xl font-bold text-lg shadow-lg disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {isSubmitting && <LoaderCircle size={20} className="animate-spin" />}
              {isSubmitting ? '保存中...' : '保存商品'}
            </motion.button>
          </div>

          </div>

        </form>
      </main>
      
      {/* Long Press Menu */}
      
    </motion.div>
  );
}
