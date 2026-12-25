import { Link } from 'react-router-dom';
import { createPortal } from 'react-dom';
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
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { useProductStore } from '@/store/useProductStore';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { App as CapacitorApp } from '@capacitor/app';
import { FilePicker } from '@capawesome/capacitor-file-picker';
import { pageTransition } from '@/lib/pageTransition';
import { checkForAppUpdate, installLatestApk, type AppUpdateProgress } from '@/lib/appUpdate';
import { decodeBase64ToBytes, decodeBase64ToUtf8, encodeBytesToBase64 } from '@/lib/backupCodec';
import { BottomSheet } from '@/components/BottomSheet';
import { ProductQuickView, type QuickViewAnchor } from '@/components/ProductQuickView';
import { ResolvedImage } from '@/components/ResolvedImage';
import {
  buildBackupArchive,
  isZipBackup,
  parseLegacyBackup,
  parseZipBackup,
  restoreBackupProducts,
} from '@/lib/backupArchive';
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
      className="miuix-row"
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold text-ink">{title}</span>
        <span className="mt-0.5 block truncate text-xs text-ink-2">{subtitle}</span>
      </span>
      <ChevronRight size={18} className="shrink-0 text-ink-3" />
    </button>
  );
}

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
  const [quickView, setQuickView] = useState<{ id: string; rect: QuickViewAnchor } | null>(null);
  const pressTimerRef = useRef<number | null>(null);
  const pressStartRef = useRef<{ x: number; y: number } | null>(null);
  const longPressFiredRef = useRef(false);

  const quickProduct = quickView
    ? products.find((item) => String(item.id) === quickView.id) ?? null
    : null;

  useEffect(
    () => () => {
      if (pressTimerRef.current) window.clearTimeout(pressTimerRef.current);
    },
    [],
  );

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

  // Long-press a card to open a read-only floating preview.
  const cancelLongPress = () => {
    if (pressTimerRef.current) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    pressStartRef.current = null;
  };

  const startLongPress = (event: ReactPointerEvent<HTMLAnchorElement>, product: Product) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    cancelLongPress();
    longPressFiredRef.current = false;
    pressStartRef.current = { x: event.clientX, y: event.clientY };
    const card = event.currentTarget;
    pressTimerRef.current = window.setTimeout(() => {
      pressTimerRef.current = null;
      longPressFiredRef.current = true;
      const rect = card.getBoundingClientRect();
      setQuickView({
        id: String(product.id),
        rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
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

  const closeQuickView = useCallback(() => setQuickView(null), []);

  // Android backup export
  const handleExport = async () => {
    setMoreOpen(false);
    await wait(220);

    const fileName = `wahaha_backup_${new Date().toISOString().split('T')[0]}.zip`;
    let data = '';

    try {
      // Images are stored raw inside the zip (no base64 inflation), which
      // shrinks the backup by roughly a quarter compared to the old JSON file.
      const archive = await buildBackupArchive(products);
      data = encodeBytesToBase64(archive);

      await Filesystem.writeFile({
        path: fileName,
        data,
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
          data,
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
        types: ['application/json', 'application/zip', 'application/x-zip-compressed', 'application/octet-stream'],
        readData: true,
      });

      const file = result.files?.[0];
      if (!file?.data) return;

      // FilePicker returns base64 bytes. Decode as bytes first so both the new
      // zip archive and legacy JSON backups (UTF-8, Chinese text) can be read.
      const rawBytes = decodeBase64ToBytes(file.data);
      let parsedProducts: Product[];
      let images: ReturnType<typeof parseZipBackup>['images'] | undefined;
      if (isZipBackup(rawBytes)) {
        const parsed = parseZipBackup(rawBytes);
        parsedProducts = parsed.products;
        images = parsed.images;
      } else {
        const jsonContent = decodeBase64ToUtf8(file.data);
        parsedProducts = parseLegacyBackup(jsonContent);
      }

      const confirmed = await confirmAction({
        title: `导入 ${parsedProducts.length} 个商品？`,
        description: `导入后将覆盖当前收藏的 ${products.length} 个商品，此操作无法撤销。`,
        confirmText: '覆盖导入',
        tone: 'danger',
      });

      if (confirmed) {
        // Both formats end up as blob references; legacy backups carry inline
        // data URLs, zip backups carry raw image entries.
        const restored = await restoreBackupProducts(parsedProducts, images);
        setProducts(restored);
        toast(`已导入 ${restored.length} 个商品`);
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
      className={cn('page-shell flex flex-col bg-canvas', !active && 'pointer-events-none')}
      style={{ zIndex: 1 }}
      initial={false}
      animate={{ x: active ? '0%' : '-18%' }}
      transition={pageTransition}
      aria-hidden={active ? undefined : true}
    >
      <header
        className="relative z-20 shrink-0 bg-canvas px-4"
        style={{ paddingTop: 'max(env(safe-area-inset-top), 35px)' }}
      >
        <div className="flex h-14 items-center justify-between">
          <div className="flex min-w-0 items-baseline gap-2">
            <h1 className="text-[23px] font-bold tracking-tight text-ink">袜哈哈</h1>
            {products.length > 0 && (
              <span className="text-xs font-medium tabular-nums text-ink-3">
                {hasActive ? `${filteredProducts.length} / ${products.length}` : `${products.length} 件`}
              </span>
            )}
          </div>
          {products.length > 0 && (
            <button
              type="button"
              role="switch"
              aria-checked={hideImages}
              aria-label="无图模式"
              onClick={() => setHideImages(!hideImages)}
              className={cn(
                'miuix-press flex h-10 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold',
                hideImages
                  ? 'bg-brand text-white shadow-[0_4px_12px_-4px_rgba(52,130,255,0.6)]'
                  : 'bg-surface text-ink-2 border border-black/[0.06]',
              )}
            >
              <ImageOff size={15} strokeWidth={2.2} />
              无图
            </button>
          )}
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
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3"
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
                className="miuix-input h-11 rounded-control pl-10 pr-10 text-[15px]"
              />
              {query.length > 0 && (
                <button
                  type="button"
                  aria-label="清空搜索"
                  onClick={() => setQuery('')}
                  className="miuix-icon-btn absolute right-1.5 top-1/2 h-8 w-8 -translate-y-1/2 text-ink-3"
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
                className="miuix-press flex h-8 items-center gap-1 rounded-full bg-brand-soft pl-3 pr-2 text-xs font-semibold text-brand-dark"
              >
                {chip.label}
                <X size={13} className="text-brand/60" />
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
                  className={cn(
                    'miuix-press block select-none',
                    quickView?.id === String(product.id) && 'quick-view-source',
                  )}
                  draggable={false}
                  onPointerDown={(event) => startLongPress(event, product)}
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
                            src={product.cover_url}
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
            })}
          </main>
        ) : products.length === 0 ? (
          <div className="fade-up flex flex-col items-center px-8 pb-10 pt-20 text-center">
            <div className="miuix-card mb-5 flex h-16 w-16 items-center justify-center rounded-card text-brand">
              <Sparkles size={26} />
            </div>
            <p className="text-[16px] font-semibold text-ink">还没有收藏</p>
            <p className="mt-1.5 text-[13px] leading-relaxed text-ink-3">
              点击下方的 + 按钮，添加第一件商品
            </p>
            <Link
              to="/add"
              className="miuix-btn-primary mt-6 h-11 gap-1.5 rounded-full px-5 text-sm"
            >
              <Plus size={16} strokeWidth={2.4} />
              添加商品
            </Link>
          </div>
        ) : (
          <div className="fade-up flex flex-col items-center px-8 pb-10 pt-16 text-center">
            <div className="miuix-card mb-5 flex h-16 w-16 items-center justify-center rounded-card text-ink-3">
              <SearchX size={26} />
            </div>
            <p className="text-[16px] font-semibold text-ink">没有找到相关商品</p>
            <p className="mt-1.5 text-[13px] leading-relaxed text-ink-3">
              换个关键词，或调整筛选条件试试
            </p>
            <button
              type="button"
              onClick={clearAll}
              className="miuix-btn-soft mt-6 h-11 rounded-full px-5 text-sm"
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
        <div className="gpu-layer pointer-events-auto grid h-16 w-[264px] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center rounded-full bg-surface px-2 shadow-miuix-dock border border-black/[0.06]">
          <button
            type="button"
            onClick={() => setFilterOpen(true)}
            aria-label={activeFilterCount > 0 ? `筛选，已选择 ${activeFilterCount} 项` : '筛选'}
            className="miuix-press flex h-11 items-center gap-1.5 justify-self-start rounded-full pl-3 pr-2.5 text-sm font-semibold text-ink active:bg-surface-2"
          >
            <SlidersHorizontal size={17} strokeWidth={2.2} className="text-brand" />
            筛选
            {activeFilterCount > 0 && (
              <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-brand px-1 text-[11px] font-semibold leading-none text-white">
                {activeFilterCount}
              </span>
            )}
          </button>

          <Link
            to="/add"
            aria-label="添加商品"
            className="miuix-press flex h-12 w-12 items-center justify-center rounded-full bg-brand text-white shadow-miuix-fab"
          >
            <Plus size={26} strokeWidth={2.4} />
          </Link>

          <div className="flex w-full items-center justify-center gap-0.5">
            {hasActive && (
              <button
                type="button"
                onClick={clearAll}
                aria-label="清除搜索与筛选"
                className="miuix-icon-btn flex h-10 w-10 items-center justify-center text-ink-2"
              >
                <RotateCcw size={17} strokeWidth={2.2} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-label="更多操作"
              className="miuix-icon-btn flex h-10 w-10 items-center justify-center text-ink"
            >
              <MoreHorizontal size={22} />
            </button>
          </div>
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
            subtitle="把全部商品打包为压缩备份文件（.zip）"
            onClick={() => void handleExport()}
          />
          <SheetRow
            icon={<Download size={18} />}
            title="导入备份"
            subtitle="支持 .zip 压缩备份与旧版 .json 备份，将覆盖当前数据"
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
        <p className="pt-3 text-center text-xs text-ink-3">袜哈哈 · v{appVersion}</p>
      </BottomSheet>

      <AnimatePresence>
        {updateProgress && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[70] flex items-center justify-center bg-ink/40 px-6"
          >
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.2, ease: [0.22, 0.61, 0.36, 1] }}
              className="gpu-layer w-full max-w-sm rounded-sheet bg-surface p-6 shadow-miuix-sheet"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-[17px] font-bold text-ink">
                    {updateProgress.stage === 'installing' ? '准备安装更新' : '正在下载更新'}
                  </div>
                  <div className="mt-0.5 truncate text-[13px] text-ink-2">
                    {updateTargetVersion ? `新版本 v${updateTargetVersion}` : '正在获取安装包'}
                  </div>
                </div>
                {!updateIndeterminate && updateProgress.stage !== 'installing' && (
                  <span className="shrink-0 text-[22px] font-bold tabular-nums leading-none text-brand">
                    {updatePercent}%
                  </span>
                )}
              </div>

              <div className="mt-5 h-2 overflow-hidden rounded-full bg-surface-2">
                {updateIndeterminate ? (
                  <div className="indeterminate-bar h-full w-1/3 rounded-full bg-brand" />
                ) : (
                  <div
                    className="h-full rounded-full bg-brand transition-[width] duration-200 ease-out"
                    style={{ width: `${updatePercent}%` }}
                  />
                )}
              </div>

              <div className="mt-3 flex items-center justify-between gap-3 text-xs text-ink-2">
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

      {createPortal(
        <AnimatePresence>
          {quickView && quickProduct && (
            <ProductQuickView
              key="quick-view"
              product={quickProduct}
              anchor={quickView.rect}
              onClose={closeQuickView}
            />
          )}
        </AnimatePresence>,
        document.body,
      )}
    </motion.div>
  );
}

export default memo(Home);
