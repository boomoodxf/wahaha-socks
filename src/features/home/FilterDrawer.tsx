import { Drawer } from 'vaul';
import { useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { THICKNESS_OPTIONS, MATERIAL_OPTIONS, CROTCH_TYPE_OPTIONS, FilterState } from '@/types';
import { Filter, SlidersHorizontal } from 'lucide-react';

interface FilterDrawerProps {
  onApply: (filters: FilterState) => void;
}

const emptyFilters = (): FilterState => ({
  thickness: [],
  material: [],
  crotch_type: [],
});

export function FilterDrawer({ onApply }: FilterDrawerProps) {
  const [open, setOpen] = useState(false);
  const [filters, setFilters] = useState<FilterState>(emptyFilters);
  const touchStartY = useRef(0);
  const touchEndY = useRef(0);

  const selectedCount = filters.thickness.length + filters.material.length + filters.crotch_type.length;

  const toggleFilter = (category: keyof FilterState, value: string) => {
    setFilters((prev) => {
      const current = prev[category] as string[];
      const exists = current.includes(value);
      return {
        ...prev,
        [category]: exists
          ? current.filter((item) => item !== value)
          : [...current, value],
      };
    });
  };

  const handleReset = () => {
    const nextFilters = emptyFilters();
    setFilters(nextFilters);
    onApply(nextFilters);
  };

  const handleApply = () => {
    onApply(filters);
    setOpen(false);
  };

  const handleTriggerTouchStart = (event: React.TouchEvent) => {
    touchStartY.current = event.targetTouches[0].clientY;
    touchEndY.current = event.targetTouches[0].clientY;
  };

  const handleTriggerTouchMove = (event: React.TouchEvent) => {
    touchEndY.current = event.targetTouches[0].clientY;
  };

  const handleTriggerTouchEnd = () => {
    const deltaY = touchStartY.current - touchEndY.current;
    if (deltaY > 32) {
      setOpen(true);
    }
    touchStartY.current = 0;
    touchEndY.current = 0;
  };

  const optionClassName = (selected: boolean) => cn(
    'px-4 py-2 rounded-full border text-sm transition-[color,background-color,border-color,transform] duration-150 active:scale-[0.98]',
    selected
      ? 'bg-black text-white border-black shadow-sm'
      : 'bg-white text-gray-700 border-gray-200 hover:border-gray-400',
  );

  return (
    <Drawer.Root shouldScaleBackground={false} open={open} onOpenChange={setOpen}>
      <Drawer.Trigger asChild>
        <button
          type="button"
          aria-label={selectedCount > 0 ? `打开筛选，已选择 ${selectedCount} 项` : '打开筛选'}
          className="group w-full h-full flex items-center justify-center cursor-grab active:cursor-grabbing"
          onTouchStart={handleTriggerTouchStart}
          onTouchMove={handleTriggerTouchMove}
          onTouchEnd={handleTriggerTouchEnd}
        >
          <span className="absolute right-6 text-gray-400 flex items-center gap-1 transition-transform duration-150 group-active:scale-95">
            <SlidersHorizontal size={20} />
            {selectedCount > 0 && (
              <span className="min-w-5 h-5 px-1 rounded-full bg-black text-white text-[11px] font-semibold flex items-center justify-center">
                {selectedCount}
              </span>
            )}
          </span>
        </button>
      </Drawer.Trigger>

      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-40 bg-black/0 data-[state=open]:bg-black/35 transition-colors duration-200" />
        <Drawer.Content
          className="fixed bottom-0 left-0 right-0 z-50 flex h-[85dvh] flex-col rounded-t-3xl bg-white shadow-[0_-18px_50px_rgba(0,0,0,0.16)] outline-none"
          style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        >
          <div className="scroll-area flex-1 overflow-y-auto rounded-t-3xl bg-white p-4">
            <div className="mx-auto mb-7 h-1.5 w-12 flex-shrink-0 rounded-full bg-zinc-300" />

            <div className="mx-auto max-w-md space-y-8">
              <div className="flex items-center justify-between">
                <div>
                  <Drawer.Title className="text-2xl font-bold">筛选</Drawer.Title>
                  <Drawer.Description className="mt-1 text-sm text-gray-400">
                    {selectedCount > 0 ? `已选择 ${selectedCount} 项条件` : '选择条件后应用到商品列表'}
                  </Drawer.Description>
                </div>
                <Filter className="h-6 w-6 text-gray-400" />
              </div>

              <section>
                <h3 className="mb-3 font-semibold">厚度</h3>
                <div className="flex flex-wrap gap-2">
                  {THICKNESS_OPTIONS.map((option) => (
                    <button
                      type="button"
                      key={option}
                      onClick={() => toggleFilter('thickness', option)}
                      className={optionClassName(filters.thickness.includes(option))}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              </section>

              <section>
                <h3 className="mb-3 font-semibold">材质</h3>
                <div className="flex flex-wrap gap-2">
                  {MATERIAL_OPTIONS.map((option) => (
                    <button
                      type="button"
                      key={option.value}
                      onClick={() => toggleFilter('material', option.value)}
                      className={optionClassName(filters.material.includes(option.value))}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </section>

              <section>
                <h3 className="mb-3 font-semibold">裆型</h3>
                <div className="flex flex-wrap gap-2">
                  {CROTCH_TYPE_OPTIONS.map((option) => (
                    <button
                      type="button"
                      key={option.value}
                      onClick={() => toggleFilter('crotch_type', option.value)}
                      className={optionClassName(filters.crotch_type.includes(option.value))}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </section>
            </div>
          </div>

          <div className="mt-auto flex gap-3 border-t bg-gray-50 p-4">
            <button
              type="button"
              onClick={handleReset}
              className="flex-1 rounded-xl border border-gray-300 bg-white py-3 font-semibold transition-transform duration-150 active:scale-[0.97]"
            >
              重置
            </button>
            <button
              type="button"
              onClick={handleApply}
              className="flex-[2] rounded-xl bg-black py-3 font-semibold text-white shadow-sm transition-transform duration-150 active:scale-[0.98]"
            >
              应用筛选{selectedCount > 0 ? ` · ${selectedCount}` : ''}
            </button>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
