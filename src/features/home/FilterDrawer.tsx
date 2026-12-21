import { BottomSheet } from '@/components/BottomSheet';
import { cn } from '@/lib/utils';
import {
  CROTCH_TYPE_OPTIONS,
  FilterState,
  MATERIAL_OPTIONS,
  THICKNESS_OPTIONS,
} from '@/types';
import { useEffect, useMemo, useState } from 'react';
import { emptyFilters } from '@/lib/filters';
import { Check } from 'lucide-react';

interface FilterDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  value: FilterState;
  onApply: (filters: FilterState) => void;
  countFor: (filters: FilterState) => number;
}

type Option = { label: string; value: string };

function FilterSection({
  title,
  options,
  selected,
  onToggle,
}: {
  title: string;
  options: Option[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  return (
    <section className="pt-4 first:pt-2">
      <h3 className="mb-2.5 text-[13px] font-semibold text-zinc-500">{title}</h3>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const active = selected.includes(option.value);
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              onClick={() => onToggle(option.value)}
              className={cn(
                'flex h-10 items-center gap-1 rounded-xl px-4 text-sm font-medium transition-[color,background-color,transform] duration-150 active:scale-[0.96]',
                active ? 'bg-zinc-900 text-white' : 'bg-zinc-100 text-zinc-700',
              )}
            >
              {active && <Check size={14} strokeWidth={2.5} />}
              {option.label}
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function FilterDrawer({ open, onOpenChange, value, onApply, countFor }: FilterDrawerProps) {
  const [draft, setDraft] = useState<FilterState>(value);

  useEffect(() => {
    if (open) setDraft(value);
  }, [open, value]);

  const selectedCount = draft.thickness.length + draft.material.length + draft.crotch_type.length;
  const resultCount = useMemo(() => countFor(draft), [countFor, draft]);

  const thicknessOptions = useMemo<Option[]>(
    () => THICKNESS_OPTIONS.map((item) => ({ label: item, value: item })),
    [],
  );

  const toggleFilter = (category: keyof FilterState, optionValue: string) => {
    setDraft((prev) => {
      const current = prev[category];
      const exists = current.includes(optionValue);
      return {
        ...prev,
        [category]: exists ? current.filter((item) => item !== optionValue) : [...current, optionValue],
      };
    });
  };

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title="筛选"
      description={selectedCount > 0 ? `已选择 ${selectedCount} 项条件` : '按厚度、材质、裆型快速缩小范围'}
      footer={
        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={() => setDraft(emptyFilters())}
            disabled={selectedCount === 0}
            className="h-12 flex-1 rounded-2xl bg-zinc-100 text-[15px] font-semibold text-zinc-700 transition-[transform,color] duration-150 active:scale-[0.97] disabled:text-zinc-400"
          >
            重置
          </button>
          <button
            type="button"
            disabled={resultCount === 0}
            onClick={() => {
              onApply(draft);
              onOpenChange(false);
            }}
            className="h-12 flex-[1.6] rounded-2xl bg-zinc-900 text-[15px] font-semibold text-white transition-[transform,background-color] duration-150 active:scale-[0.97] disabled:bg-zinc-300"
          >
            {resultCount === 0 ? '没有符合条件的商品' : `查看 ${resultCount} 件商品`}
          </button>
        </div>
      }
    >
      <FilterSection
        title="厚度"
        options={thicknessOptions}
        selected={draft.thickness}
        onToggle={(optionValue) => toggleFilter('thickness', optionValue)}
      />
      <FilterSection
        title="材质"
        options={MATERIAL_OPTIONS}
        selected={draft.material}
        onToggle={(optionValue) => toggleFilter('material', optionValue)}
      />
      <FilterSection
        title="裆型"
        options={CROTCH_TYPE_OPTIONS}
        selected={draft.crotch_type}
        onToggle={(optionValue) => toggleFilter('crotch_type', optionValue)}
      />
    </BottomSheet>
  );
}
