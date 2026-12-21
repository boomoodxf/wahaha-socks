import { Link } from 'react-router-dom';
import {
  ChevronRight,
  Download,
  ImageOff,
  Images,
  MoreHorizontal,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  SearchX,
  SlidersHorizontal,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { FilterDrawer } from '@/features/home/FilterDrawer';
import { FilterState, Product } from '@/types';
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useProductStore } from '@/store/useProductStore';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { App as CapacitorApp } from '@capacitor/app';
import { FilePicker } from '@capawesome/capacitor-file-picker';
import { pageTransition } from '@/lib/pageTransition';
import { checkForAppUpdate, installLatestApk, type AppUpdateProgress } from '@/lib/appUpdate';
import { decodeBase64ToUtf8, encodeUtf8ToBase64, repairBackupValue } from '@/lib/backupCodec';
import { BottomSheet } from '@/components/BottomSheet';
import { confirmAction } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import { cn, normalizeStock } from '@/lib/utils';
import { useHideCardImages } from '@/hooks/useHideCardImages';
import { consumeHomeScrollReset } from '@/lib/homeScroll';
import {
  countActiveFilters,
  describeFilters,
  emptyFilters,
  filterProducts,
  getMaterialLabel,
  matchesFilters,
  matchesQuery,
} from '@/lib/filters';

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

function formatBytes(bytes: number) {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** index;
  return `${value >= 10 || index === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[index]}`;
}

function SheetRow({
  icon,
  title,
  subtitle,
  onClick,
  disabled,
}: {
  icon: ReactNode;
  title: string;
  subtitle: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex w-full items-center gap-3.5 rounded-2xl px-2 py-3 text-left transition-[background-color,transform] duration-150 active:scale-[0.985] active:bg-zinc-100 disabled:opacity-60"
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-700">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold text-zinc-900">{title}</span>
        <span className="mt-0.5 block truncate text-xs text-zinc-500">{subtitle}</span>
      </span>
      <ChevronRight size={18} className="shrink-0 text-zinc-300" />
    </button>
  );
}

function StockBadge({ stock }: { stock: number }) {
  const tone =
    stock === 0
      ? 'bg-red-50 text-red-500'
      : stock <= 3
        ? 'bg-amber-50 text-amber-600'
        : 'bg-zinc-100 text-zinc-600';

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

function Home({ active }: { active: boolean }) {
  const products = useProductStore((state) => state.products);
  const setProducts = useProductStore((state) => state.setProducts);

  const rootRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [hideImages, setHideImages] = useHideCardImages();
  const [activeFilters, setActiveFilters] = useState<FilterState>(emptyFilters);
  const [query, setQuery] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [updateProgress, setUpdateProgress] = useState<AppUpdateProgress | null>(null);
  const [updateTargetVersion, setUpdateTargetVersion] = useState<string | null>(null);
  const [appVersion, setAppVersion] = useState(__APP_VERSION__);

  // Home sits underneath the detail/edit pages; make it inert while covered.
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    el.toggleAttribute('inert', !active);
  }, [active]);

  // Adding a product prepends it to the grid, so show the top on the way back.
  useEffect(() => {
    if (!active) return;
    if (consumeHomeScrollReset()) {
      scrollRef.current?.scrollTo({ top: 0 });
    }
  }, [active]);

  useEffect(() => {
    void CapacitorApp.getInfo()
      .then((info) => setAppVersion(info.version || '1.3.5'))
      .catch((error) => console.error('Failed to read app version:', error));
  }, []);

  const filteredProducts = useMemo(
    () => filterProducts(products, activeFilters, query),
    [products, activeFilters, query],
  );

  const countFor = useCallback(
    (filters: FilterState) =>
      products.filter((product) => matchesFilters(product, filters) && matchesQuery(product, query)).length,
    [products, query],
  );

  const activeFilterCount = countActiveFilters(activeFilters);
  const chips = describeFilters(activeFilters);
  const trimmedQuery = query.trim();
  const hasActive = chips.length > 0 || trimmedQuery.length > 0;

  const removeChip = (key: 'thickness' | 'material' | 'crotch_type', chipValue: string) => {
    setActiveFilters((prev) => ({
      ...prev,
      [key]: prev[key].filter((item) => item !== chipValue),
    }));
  };

  const clearAll = () => {
    setActiveFilters(emptyFilters());
    setQuery('');
  };

  // Android backup export
  const handleExport = async () => {
    setMoreOpen(false);
    await wait(220);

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
        toast('已保存到文档目录，可在文件管理器中查看');
      } catch (saveError) {
        console.error('Android export failed:', saveError);
        toast('导出失败，请检查文件权限后重试', 'error');
      }
    }
  };

  // Android backup import
  const handleImportClick = async () => {
    setMoreOpen(false);
    await wait(220);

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
        toast('文件格式错误：必须是商品数组', 'error');
        return;
      }

      const confirmed = await confirmAction({
        title: `导入 ${json.length} 个商品？`,
        description: `导入后将覆盖当前收藏的 ${products.length} 个商品，此操作无法撤销。`,
        confirmText: '覆盖导入',
        tone: 'danger',
      });

      if (confirmed) {
        const normalized = (json as Product[]).map((item) => ({
          ...item,
          stock: normalizeStock(item?.stock),
        }));
        setProducts(normalized);
        toast(`已导入 ${normalized.length} 个商品`);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (/cancel/i.test(message)) return;
      console.error('Android backup import failed:', error);
      toast('导入失败：文件损坏或格式不正确', 'error');
    }
  };

  const handleUpdate = async () => {
    if (isCheckingUpdate || updateProgress) return;

    setMoreOpen(false);
    await wait(200);
    setIsCheckingUpdate(true);

    try {
      const updateInfo = await checkForAppUpdate();

      if (!updateInfo.hasUpdate) {
        toast(`当前已是最新版本 v${updateInfo.currentVersion}`, 'info');
        return;
      }

      const confirmed = await confirmAction({
        title: `发现新版本 v${updateInfo.latestVersion}`,
        description: `当前版本 v${updateInfo.currentVersion}${
          updateInfo.assetSize ? `，安装包 ${formatBytes(updateInfo.assetSize)}` : ''
        }。是否立即下载并安装？`,
        confirmText: '立即更新',
      });

      if (!confirmed) return;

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

      window.setTimeout(() => {
        setUpdateProgress(null);
        setUpdateTargetVersion(null);
      }, 2600);
    } catch (error) {
      console.error('Update failed:', error);
      setUpdateProgress(null);
      setUpdateTargetVersion(null);
      toast(`更新失败：${error instanceof Error ? error.message : String(error)}`, 'error');
    } finally {
      setIsCheckingUpdate(false);
    }
  };

  const updatePercent = updateProgress
    ? Math.max(0, Math.min(100, Math.round(updateProgress.percent)))
    : 0;
  const updateIndeterminate = !!updateProgress && (updateProgress.indeterminate || updateProgress.percent < 0);

  return (
    <motion.div
      ref={rootRef}
      className={cn('page-shell flex flex-col bg-[#fafafa]', !active && 'pointer-events-none')}
      style={{ zIndex: 1 }}
      initial={false}
      animate={{ x: active ? '0%' : '-18%' }}
      transition={pageTransition}
      aria-hidden={active ? undefined : true}
    >
      <header
        className="relative z-20 shrink-0 bg-[#fafafa] px-4"
        style={{ paddingTop: 'max(env(safe-area-inset-top), 35px)' }}
      >
        <div className="flex h-14 items-center justify-between">
          <div className="flex min-w-0 items-baseline gap-2">
            <h1 className="text-[22px] font-bold tracking-tight text-zinc-900">袜哈哈</h1>
            {products.length > 0 && (
              <span className="text-xs font-medium tabular-nums text-zinc-400">
                {hasActive ? `${filteredProducts.length} / ${products.length}` : `${products.length} 件`}
              </span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {products.length > 0 && (
              <button
                type="button"
                role="switch"
                aria-checked={hideImages}
                aria-label="无图模式"
                onClick={() => setHideImages(!hideImages)}
                className={cn(
                  'flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition-[background-color,color,transform] duration-150 active:scale-95',
                  hideImages
                    ? 'bg-zinc-900 text-white'
                    : 'bg-white text-zinc-600 ring-1 ring-zinc-200/90',
                )}
              >
                <ImageOff size={15} strokeWidth={2.2} />
                无图
              </button>
            )}
            <button
              type="button"
              aria-label="更多操作"
              onClick={() => setMoreOpen(true)}
              className="-mr-2 flex h-10 w-10 items-center justify-center rounded-full text-zinc-800 transition-[background-color,transform] duration-150 active:scale-90 active:bg-zinc-200/70"
            >
              <MoreHorizontal size={24} />
            </button>
          </div>
        </div>
      </header>

      <div
        ref={scrollRef}
        className="scroll-area relative min-h-0 flex-1 overflow-y-auto"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 112px)' }}
      >
        {products.length > 0 && (
          <div className="px-4 pb-3 pt-1">
            <div className="relative">
              <Search
                size={18}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400"
              />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                type="text"
                inputMode="search"
                enterKeyHint="search"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                aria-label="搜索商品"
                placeholder="搜索品牌、货号、备注"
                className="h-11 w-full rounded-full border border-transparent bg-white pl-10 pr-10 text-[15px] text-zinc-900 shadow-[0_1px_2px_rgba(0,0,0,0.04)] outline-none ring-1 ring-zinc-200/70 transition-[box-shadow,border-color] duration-150 placeholder:text-zinc-400 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900"
              />
              {query.length > 0 && (
                <button
                  type="button"
                  aria-label="清空搜索"
                  onClick={() => setQuery('')}
                  className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-zinc-400 transition-transform duration-150 active:scale-90 active:bg-zinc-100"
                >
                  <X size={16} />
                </button>
              )}
            </div>
          </div>
        )}

        {chips.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 px-4 pb-3">
            {chips.map((chip) => (
              <button
                key={`${chip.key}-${chip.value}`}
                type="button"
                onClick={() => removeChip(chip.key, chip.value)}
                aria-label={`移除筛选 ${chip.label}`}
                className="flex h-8 items-center gap-1 rounded-full bg-zinc-900 pl-3 pr-2 text-xs font-medium text-white transition-transform duration-150 active:scale-95"
              >
                {chip.label}
                <X size={13} className="text-white/70" />
              </button>
            ))}
          </div>
        )}

        {filteredProducts.length > 0 ? (
          <main className="grid grid-cols-2 gap-x-3 gap-y-4 px-4 pt-1">
            {filteredProducts.map((product, index) => {
              const stock = normalizeStock(product.stock);
              return (
              <div
                key={product.id}
                className="product-card fade-up"
                style={{ animationDelay: `${Math.min(index * 35, 240)}ms` }}
              >
                <Link
                  to={`/product/${encodeURIComponent(String(product.id))}`}
                  className="block transition-transform duration-150 ease-out active:scale-[0.97]"
                >
                  <div className="overflow-hidden rounded-[18px] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04),0_10px_24px_-16px_rgba(0,0,0,0.28)] ring-1 ring-black/[0.04]">
                    {!hideImages ? (
                      <>
                        <div className="relative aspect-[3/4] overflow-hidden bg-zinc-100">
                          <img
                            src={product.cover_url}
                            alt={product.brand || '商品图片'}
                            loading="lazy"
                            decoding="async"
                            className="pointer-events-none h-full w-full object-cover"
                          />
                          {product.cover_url_2 && (
                            <span className="absolute right-2 top-2 flex h-6 items-center gap-1 rounded-full bg-black/45 px-2 text-[10px] font-semibold text-white">
                              <Images size={11} />
                              2
                            </span>
                          )}
                        </div>
                        <div className="px-3 pb-3 pt-2.5">
                          <div className="flex items-center justify-between gap-1.5">
                            <p className="min-w-0 truncate text-[15px] font-semibold leading-snug text-zinc-900">
                              {product.brand}
                            </p>
                            <StockBadge stock={stock} />
                          </div>
                          <p className="mt-1 truncate text-xs text-zinc-500">
                            <span className="font-semibold text-zinc-700">{product.thickness}</span>
                            <span className="mx-1 text-zinc-300">·</span>
                            {getMaterialLabel(product.material)}
                            {product.item_no && (
                              <>
                                <span className="mx-1 text-zinc-300">·</span>
                                {product.item_no}
                              </>
                            )}
                          </p>
                        </div>
                      </>
                    ) : (
                      <div className="px-3.5 py-3">
                        <div className="flex items-center justify-between gap-1.5">
                          <p className="min-w-0 truncate text-[15px] font-semibold leading-snug text-zinc-900">
                            {product.brand}
                          </p>
                          <StockBadge stock={stock} />
                        </div>
                        <p className="mt-1 truncate text-xs text-zinc-500">
                          <span className="font-semibold text-zinc-700">{product.thickness}</span>
                          <span className="mx-1 text-zinc-300">·</span>
                          {getMaterialLabel(product.material)}
                        </p>
                        {product.item_no && (
                          <p className="mt-1.5 truncate text-[11px] tabular-nums text-zinc-400">
                            货号 {product.item_no}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </Link>
              </div>
              );
            })}
          </main>
        ) : products.length === 0 ? (
          <div className="fade-up flex flex-col items-center px-8 pb-10 pt-20 text-center">
            <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-[22px] bg-white text-zinc-300 shadow-[0_8px_24px_-12px_rgba(0,0,0,0.2)] ring-1 ring-zinc-100">
              <Sparkles size={26} />
            </div>
            <p className="text-[16px] font-semibold text-zinc-900">还没有收藏</p>
            <p className="mt-1.5 text-[13px] leading-relaxed text-zinc-400">
              点击下方的 + 按钮，添加第一件商品
            </p>
            <Link
              to="/add"
              className="mt-6 inline-flex h-10 items-center gap-1.5 rounded-full bg-zinc-900 px-5 text-sm font-semibold text-white transition-transform duration-150 active:scale-95"
            >
              <Plus size={16} strokeWidth={2.4} />
              添加商品
            </Link>
          </div>
        ) : (
          <div className="fade-up flex flex-col items-center px-8 pb-10 pt-16 text-center">
            <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-[22px] bg-white text-zinc-300 shadow-[0_8px_24px_-12px_rgba(0,0,0,0.2)] ring-1 ring-zinc-100">
              <SearchX size={26} />
            </div>
            <p className="text-[16px] font-semibold text-zinc-900">没有找到相关商品</p>
            <p className="mt-1.5 text-[13px] leading-relaxed text-zinc-400">
              换个关键词，或调整筛选条件试试
            </p>
            <button
              type="button"
              onClick={clearAll}
              className="mt-6 inline-flex h-10 items-center rounded-full bg-white px-5 text-sm font-semibold text-zinc-800 ring-1 ring-zinc-200 transition-transform duration-150 active:scale-95"
            >
              清除搜索与筛选
            </button>
          </div>
        )}
      </div>

      {/* Floating bottom dock */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex justify-center px-6"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 16px)' }}
      >
        <div className="gpu-layer pointer-events-auto grid h-16 w-[264px] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center rounded-full bg-white px-2 shadow-[0_14px_36px_-10px_rgba(0,0,0,0.3),0_2px_6px_rgba(0,0,0,0.05)] ring-1 ring-black/[0.06]">
          <button
            type="button"
            onClick={() => setFilterOpen(true)}
            aria-label={activeFilterCount > 0 ? `筛选，已选择 ${activeFilterCount} 项` : '筛选'}
            className="flex h-11 items-center gap-1.5 justify-self-start rounded-full pl-3 pr-2.5 text-sm font-semibold text-zinc-800 transition-[background-color,transform] duration-150 active:scale-95 active:bg-zinc-100"
          >
            <SlidersHorizontal size={17} strokeWidth={2.2} />
            筛选
            {activeFilterCount > 0 && (
              <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-zinc-900 px-1 text-[11px] font-semibold leading-none text-white">
                {activeFilterCount}
              </span>
            )}
          </button>

          <Link
            to="/add"
            aria-label="添加商品"
            className="flex h-12 w-12 items-center justify-center rounded-full bg-zinc-900 text-white shadow-[0_8px_20px_-6px_rgba(0,0,0,0.55)] transition-transform duration-150 active:scale-90"
          >
            <Plus size={26} strokeWidth={2.4} />
          </Link>

          {hasActive ? (
            <button
              type="button"
              onClick={clearAll}
              aria-label="清除搜索与筛选"
              className="flex h-11 w-11 items-center justify-center justify-self-end rounded-full text-zinc-500 transition-[background-color,transform] duration-150 active:scale-90 active:bg-zinc-100"
            >
              <RotateCcw size={17} strokeWidth={2.2} />
            </button>
          ) : (
            <span aria-hidden className="h-11 w-11 justify-self-end" />
          )}
        </div>
      </div>

      <FilterDrawer
        open={filterOpen}
        onOpenChange={setFilterOpen}
        value={activeFilters}
        onApply={setActiveFilters}
        countFor={countFor}
      />

      <BottomSheet
        open={moreOpen}
        onOpenChange={setMoreOpen}
        title="更多"
        description={`当前共收藏 ${products.length} 件商品`}
      >
        <div className="space-y-1 pb-1">
          <SheetRow
            icon={<Upload size={18} />}
            title="导出备份"
            subtitle="把全部商品导出为 JSON 文件"
            onClick={() => void handleExport()}
          />
          <SheetRow
            icon={<Download size={18} />}
            title="导入备份"
            subtitle="从备份文件恢复，将覆盖当前数据"
            onClick={() => void handleImportClick()}
          />
          <SheetRow
            icon={<RefreshCw size={18} className={isCheckingUpdate ? 'animate-spin' : ''} />}
            title={isCheckingUpdate ? '正在检查更新…' : '检查更新'}
            subtitle="从 GitHub Release 获取最新版本"
            disabled={isCheckingUpdate || !!updateProgress}
            onClick={() => void handleUpdate()}
          />
        </div>
        <p className="pt-3 text-center text-xs text-zinc-400">袜哈哈 · v{appVersion}</p>
      </BottomSheet>

      <AnimatePresence>
        {updateProgress && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/45 px-6"
          >
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.2, ease: [0.22, 0.61, 0.36, 1] }}
              className="gpu-layer w-full max-w-sm rounded-[28px] bg-white p-6 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-[17px] font-bold text-zinc-900">
                    {updateProgress.stage === 'installing' ? '准备安装更新' : '正在下载更新'}
                  </div>
                  <div className="mt-0.5 truncate text-[13px] text-zinc-500">
                    {updateTargetVersion ? `新版本 v${updateTargetVersion}` : '正在获取安装包'}
                  </div>
                </div>
                {!updateIndeterminate && updateProgress.stage !== 'installing' && (
                  <span className="shrink-0 text-[22px] font-bold tabular-nums leading-none text-zinc-900">
                    {updatePercent}%
                  </span>
                )}
              </div>

              <div className="mt-5 h-2 overflow-hidden rounded-full bg-zinc-100">
                {updateIndeterminate ? (
                  <div className="indeterminate-bar h-full w-1/3 rounded-full bg-zinc-900" />
                ) : (
                  <div
                    className="h-full rounded-full bg-zinc-900 transition-[width] duration-200 ease-out"
                    style={{ width: `${updatePercent}%` }}
                  />
                )}
              </div>

              <div className="mt-3 flex items-center justify-between gap-3 text-xs text-zinc-500">
                <span>
                  {updateProgress.stage === 'installing'
                    ? '下载完成，正在打开系统安装器'
                    : updateIndeterminate
                      ? '正在下载安装包…'
                      : '下载中，请保持应用在前台'}
                </span>
                <span className="shrink-0 tabular-nums">
                  {updateProgress.totalBytes > 0
                    ? `${formatBytes(updateProgress.downloadedBytes)} / ${formatBytes(updateProgress.totalBytes)}`
                    : formatBytes(updateProgress.downloadedBytes)}
                </span>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

export default memo(Home);
