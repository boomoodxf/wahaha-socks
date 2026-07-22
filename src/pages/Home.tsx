import { Link } from 'react-router-dom';
import { Plus, Download, Upload, MoreHorizontal, RefreshCw } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { FilterDrawer } from '@/features/home/FilterDrawer';
import { FilterState, MATERIAL_OPTIONS } from '@/types';
import { useEffect, useState, useMemo } from 'react';
import { useProductStore } from '@/store/useProductStore';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { App as CapacitorApp } from '@capacitor/app';
import { FilePicker } from '@capawesome/capacitor-file-picker';
import { pageTransition, pageVariants } from '@/lib/pageTransition';
import { checkForAppUpdate, installLatestApk, type AppUpdateProgress } from '@/lib/appUpdate';
import { decodeBase64ToUtf8, encodeUtf8ToBase64, repairBackupValue } from '@/lib/backupCodec';

export default function Home({ direction }: { direction: 'forward' | 'backward' }) {
  const products = useProductStore((state) => state.products);
  const setProducts = useProductStore((state) => state.setProducts);
  const [activeFilters, setActiveFilters] = useState<FilterState>({
    thickness: [],
    material: [],
    crotch_type: []
  });
  const [showMenu, setShowMenu] = useState(false);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [updateProgress, setUpdateProgress] = useState<AppUpdateProgress | null>(null);
  const [updateTargetVersion, setUpdateTargetVersion] = useState<string | null>(null);
  const [appVersion, setAppVersion] = useState('1.3');

  useEffect(() => {
    void CapacitorApp.getInfo()
      .then((info) => setAppVersion(info.version || '1.3'))
      .catch((error) => console.error('Failed to read app version:', error));
  }, []);

  const handleApplyFilters = (filters: FilterState) => {
    setActiveFilters(filters);
  };

  const getMaterialLabel = (value: string | null) => {
    return MATERIAL_OPTIONS.find(o => o.value === value)?.label || value;
  };

  const filteredProducts = useMemo(() => {
    return products.filter(product => {
        const matchesThickness = activeFilters.thickness.length === 0 || (product.thickness && activeFilters.thickness.includes(product.thickness));
        const matchesMaterial = activeFilters.material.length === 0 || (product.material && activeFilters.material.includes(product.material));
        const matchesCrotch = activeFilters.crotch_type.length === 0 || (product.crotch_type && activeFilters.crotch_type.includes(product.crotch_type));
        
        return matchesThickness && matchesMaterial && matchesCrotch;
    });
  }, [products, activeFilters]);

  // Android backup export
  const handleExport = async () => {
    const data = JSON.stringify(repairBackupValue(products), null, 2);
    const fileName = `wahaha_backup_${new Date().toISOString().split('T')[0]}.json`;

    try {
      await Filesystem.writeFile({
        path: fileName,
        data: encodeUtf8ToBase64(data),
        directory: Directory.Cache,
      });

      const fileResult = await Filesystem.getUri({
        directory: Directory.Cache,
        path: fileName,
      });

      await Share.share({
        title: '导出商品数据',
        text: '这是您的商品数据备份',
        url: fileResult.uri,
        dialogTitle: '导出数据',
      });
    } catch (shareError) {
      console.error('Android share export failed, saving to Documents', shareError);
      try {
        await Filesystem.writeFile({
          path: fileName,
          data: encodeUtf8ToBase64(data),
          directory: Directory.Documents,
        });
        alert('已保存到文档目录，请在文件管理器中查看');
      } catch (saveError) {
        console.error('Android export failed:', saveError);
        alert(`导出失败，请检查文件权限。错误: ${saveError}`);
      }
    } finally {
      setShowMenu(false);
    }
  };

  // Android backup import
  const handleImportClick = async () => {
    try {
      const result = await FilePicker.pickFiles({
        types: ['application/json'],
        readData: true,
      });

      const file = result.files?.[0];
      if (!file?.data) return;

      // FilePicker returns base64 bytes. Decode as UTF-8 instead of using atob()
      // directly, otherwise Chinese text becomes mojibake like "æ°¸æ˜¥".
      const jsonContent = decodeBase64ToUtf8(file.data);
      const parsed = JSON.parse(jsonContent);
      const json = repairBackupValue(parsed);
      if (!Array.isArray(json)) {
        alert('文件格式错误：必须是商品数组');
        return;
      }

      if (window.confirm(`确认导入 ${json.length} 个商品吗？这将覆盖当前数据。`)) {
        setProducts(json);
        alert('导入成功！');
      }
    } catch (error) {
      console.error('Android backup import failed:', error);
      alert('导入失败：文件损坏或格式不正确');
    } finally {
      setShowMenu(false);
    }
  };

  const formatBytes = (bytes: number) => {
    if (!bytes || bytes <= 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
    const value = bytes / 1024 ** index;
    return `${value >= 10 || index === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[index]}`;
  };

  const handleUpdate = async () => {
    if (isCheckingUpdate || updateProgress) return;

    setIsCheckingUpdate(true);
    setUpdateProgress(null);
    setUpdateTargetVersion(null);
    try {
      const updateInfo = await checkForAppUpdate();

      if (!updateInfo.hasUpdate) {
        alert(`当前已是最新版本 (${updateInfo.currentVersion})`);
        setShowMenu(false);
        return;
      }

      const confirmed = window.confirm(
        `发现新版本 ${updateInfo.latestVersion}，当前版本 ${updateInfo.currentVersion}。\n\n是否立即下载并安装？`
      );

      if (!confirmed) {
        setShowMenu(false);
        return;
      }

      setShowMenu(false);
      setUpdateTargetVersion(updateInfo.latestVersion);
      setUpdateProgress({
        downloadedBytes: 0,
        totalBytes: updateInfo.assetSize || 0,
        percent: updateInfo.assetSize ? 0 : -1,
        stage: 'downloading',
        indeterminate: !updateInfo.assetSize,
      });

      await installLatestApk(updateInfo.assetUrl, updateInfo.assetName, (progress) => {
        setUpdateProgress({
          ...progress,
          totalBytes: progress.totalBytes > 0 ? progress.totalBytes : updateInfo.assetSize || 0,
        });
      });

      setUpdateProgress((current) => ({
        downloadedBytes: current?.downloadedBytes || updateInfo.assetSize || 0,
        totalBytes: current?.totalBytes || updateInfo.assetSize || 0,
        percent: 100,
        stage: 'installing',
        indeterminate: false,
      }));
    } catch (error) {
      console.error('Update failed:', error);
      setUpdateProgress(null);
      setUpdateTargetVersion(null);
      alert(`检查更新失败: ${error}`);
    } finally {
      setIsCheckingUpdate(false);
      setShowMenu(false);
    }
  };

  return (
    <motion.div
      className="page-shell bg-gray-50"
      custom={direction}
      variants={pageVariants}
      initial="enter"
      animate="center"
      exit="exit"
      transition={pageTransition}
    >
      <header
        className="fixed top-0 left-0 right-0 bg-white/95 backdrop-blur-sm shadow-sm z-50 flex items-center justify-between px-4"
        style={{ paddingTop: 'max(env(safe-area-inset-top), 35px)', paddingBottom: '1rem' }}
      >
        <div className="w-8" />
        <h1 className="text-xl font-bold text-center">袜哈哈</h1>
        <div className="relative">
          <button
            type="button"
            aria-label="更多操作"
            aria-expanded={showMenu}
            onClick={() => setShowMenu((value) => !value)}
            className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 active:scale-90 transition-[background-color,transform]"
          >
            <MoreHorizontal size={24} />
          </button>

          <AnimatePresence>
            {showMenu && (
              <motion.div
                initial={{ opacity: 0, y: -6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.97 }}
                transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                className="absolute top-full right-0 mt-2 bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden min-w-[150px] z-50 origin-top-right"
              >
                <button
                  type="button"
                  onClick={handleExport}
                  className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-50 active:bg-gray-100 transition-colors text-sm font-medium text-left"
                >
                  <Upload size={18} />
                  导出数据
                </button>
                <button
                  type="button"
                  onClick={handleImportClick}
                  className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-50 active:bg-gray-100 transition-colors text-sm font-medium text-left text-red-600"
                >
                  <Download size={18} />
                  导入数据
                </button>
                <button
                  type="button"
                  onClick={handleUpdate}
                  disabled={isCheckingUpdate || !!updateProgress}
                  className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-50 active:bg-gray-100 transition-colors text-sm font-medium text-left disabled:opacity-60"
                >
                  <RefreshCw size={18} className={isCheckingUpdate || updateProgress ? 'animate-spin' : ''} />
                  {updateProgress ? '下载中...' : isCheckingUpdate ? '检查中...' : '更新应用'}
                </button>
                <div className="border-t border-gray-100 px-4 py-2.5 text-center text-xs text-gray-400">
                  版本 v{appVersion}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </header>

      <AnimatePresence>
        {updateProgress && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/35 px-6"
          >
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 380, damping: 28 }}
              className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl"
            >
              <div className="mb-1 text-base font-semibold text-gray-900">
                {updateProgress.stage === 'installing' ? '准备安装更新' : '正在下载更新'}
              </div>
              <div className="mb-4 text-sm text-gray-500">
                {updateTargetVersion ? `新版本 v${updateTargetVersion}` : '正在获取安装包'}
              </div>

              <div className="mb-2 h-2.5 overflow-hidden rounded-full bg-gray-100">
                {updateProgress.indeterminate || updateProgress.percent < 0 ? (
                  <div className="h-full w-1/3 animate-pulse rounded-full bg-blue-500" />
                ) : (
                  <div
                    className="h-full rounded-full bg-blue-500 transition-[width] duration-200 ease-out"
                    style={{ width: `${Math.max(0, Math.min(100, updateProgress.percent))}%` }}
                  />
                )}
              </div>

              <div className="flex items-center justify-between text-xs text-gray-500">
                <span>
                  {updateProgress.stage === 'installing'
                    ? '下载完成，正在打开安装器'
                    : updateProgress.indeterminate || updateProgress.percent < 0
                      ? '正在下载安装包...'
                      : `已下载 ${Math.max(0, Math.min(100, updateProgress.percent))}%`}
                </span>
                <span>
                  {updateProgress.totalBytes > 0
                    ? `${formatBytes(updateProgress.downloadedBytes)} / ${formatBytes(updateProgress.totalBytes)}`
                    : formatBytes(updateProgress.downloadedBytes)}
                </span>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showMenu && (
          <motion.button
            type="button"
            aria-label="关闭更多操作"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-40 bg-black/5"
            onClick={() => setShowMenu(false)}
          />
        )}
      </AnimatePresence>

      <motion.div
        layoutScroll
        className="scroll-area bg-gray-50 absolute inset-0 overflow-y-auto"
        style={{ paddingTop: 'calc(max(env(safe-area-inset-top), 35px) + 60px)', paddingBottom: '120px' }}
      >
        <main className="relative p-4 grid grid-cols-2 md:grid-cols-4 gap-4">
          <AnimatePresence initial={false} mode="popLayout">
            {filteredProducts.map((product, index) => (
              <motion.div
                layout
                key={product.id}
                initial={{ opacity: 0, y: 10, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.97 }}
                transition={{
                  layout: { type: 'spring', stiffness: 420, damping: 38 },
                  opacity: { duration: 0.18 },
                  default: { duration: 0.24, delay: Math.min(index * 0.025, 0.15) },
                }}
              >
                <Link
                  to={`/product/${encodeURIComponent(String(product.id))}`}
                  className="block"
                >
                  <motion.div
                    className="bg-white rounded-xl shadow-sm overflow-hidden aspect-[3/4] relative transform-gpu"
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.97, y: 1 }}
                    transition={{ type: 'spring', stiffness: 500, damping: 32 }}
                  >
                    <img
                      src={product.cover_url}
                      alt={product.brand || 'Product'}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover pointer-events-none"
                    />
                    <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/70 via-black/25 to-transparent p-2.5 pt-10">
                      <p className="text-white text-xs font-semibold">{product.brand}</p>
                      {product.item_no && (
                        <p className="text-white/90 text-[10px] font-medium">货号: {product.item_no}</p>
                      )}
                      <p className="text-white/80 text-[10px]">{product.thickness} • {getMaterialLabel(product.material)}</p>
                    </div>
                  </motion.div>
                </Link>
              </motion.div>
            ))}

            {filteredProducts.length === 0 && (
              <motion.div
                key="empty-products"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="col-span-full text-center text-gray-400 py-10"
              >
                {products.length === 0 ? '暂无商品，点击 + 添加' : '没有符合筛选条件的商品'}
              </motion.div>
            )}
          </AnimatePresence>
        </main>
      </motion.div>

      <div
        className="fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-sm shadow-[0_-4px_16px_rgba(0,0,0,0.06)] z-30 flex items-start justify-center pt-3"
        style={{ height: 'calc(5rem + env(safe-area-inset-bottom))', paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="absolute inset-0 z-0">
          <FilterDrawer onApply={handleApplyFilters} />
        </div>

        <Link
          to="/add"
          aria-label="添加商品"
          className="relative z-10 rounded-full"
        >
          <motion.span
            className="w-14 h-14 rounded-full flex items-center justify-center bg-black text-white shadow-lg shadow-black/20"
            whileHover={{ scale: 1.04, y: -1 }}
            whileTap={{ scale: 0.9, y: 2 }}
            transition={{ type: 'spring', stiffness: 520, damping: 28 }}
          >
            <Plus size={32} strokeWidth={2} />
          </motion.span>
        </Link>
      </div>
    </motion.div>
  );
}
