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
            className="miuix-btn-soft h-12 flex-1 text-[15px]"
          >
            {options.cancelText ?? '取消'}
          </button>
          <button
            type="button"
            onClick={() => settleConfirm(true)}
            className={cn(
              'h-12 flex-[1.4] text-[15px]',
              tone === 'danger' ? 'miuix-btn-danger' : 'miuix-btn-primary',
            )}
          >
            {options.confirmText ?? '确定'}
          </button>
        </div>
      }
    />
  );
}
