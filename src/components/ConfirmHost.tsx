import { useConfirmStore, settleConfirm } from '@/lib/confirm';
import { BottomSheet } from '@/components/BottomSheet';
import { cn } from '@/lib/utils';

export function ConfirmHost() {
  const open = useConfirmStore((state) => state.open);
  const options = useConfirmStore((state) => state.options);
  if (!options) return null;

  const tone = options.tone ?? 'default';

  return (
    <BottomSheet
      open={open}
      onOpenChange={(next) => {
        if (!next) settleConfirm(false);
      }}
      title={options.title}
      description={options.description}
      footer={
        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={() => settleConfirm(false)}
            className="h-12 flex-1 rounded-2xl bg-zinc-100 text-[15px] font-semibold text-zinc-700 transition-transform duration-150 active:scale-[0.97]"
          >
            {options.cancelText ?? '取消'}
          </button>
          <button
            type="button"
            onClick={() => settleConfirm(true)}
            className={cn(
              'h-12 flex-[1.4] rounded-2xl text-[15px] font-semibold text-white transition-transform duration-150 active:scale-[0.97]',
              tone === 'danger' ? 'bg-red-500' : 'bg-zinc-900',
            )}
          >
            {options.confirmText ?? '确定'}
          </button>
        </div>
      }
    />
  );
}
