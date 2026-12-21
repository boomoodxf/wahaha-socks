import { Drawer } from 'vaul';
import { useEffect, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { pushOverlay } from '@/lib/overlay';

interface BottomSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  bodyClassName?: string;
}

export function BottomSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  bodyClassName,
}: BottomSheetProps) {
  // Let the Android hardware back button close the sheet before navigating away.
  useEffect(() => {
    if (!open) return undefined;
    return pushOverlay(() => onOpenChange(false));
  }, [open, onOpenChange]);

  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange} shouldScaleBackground={false}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-black/45" />
        <Drawer.Content className="gpu-layer fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[88dvh] w-full max-w-md flex-col rounded-t-[28px] bg-white shadow-[0_-18px_50px_rgba(0,0,0,0.18)] outline-none">
          <div className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-zinc-200" aria-hidden />
          <div className="shrink-0 px-6 pb-1 pt-3">
            <Drawer.Title className="text-[19px] font-bold tracking-tight text-zinc-900">{title}</Drawer.Title>
            {description ? (
              <Drawer.Description className="mt-1 text-sm leading-relaxed text-zinc-500">
                {description}
              </Drawer.Description>
            ) : (
              <Drawer.Description className="sr-only">{title}</Drawer.Description>
            )}
          </div>
          <div
            className={cn(
              'scroll-area min-h-0 flex-1 overflow-y-auto px-6 pb-5 pt-2',
              !footer && 'pb-[max(env(safe-area-inset-bottom),20px)]',
              bodyClassName,
            )}
          >
            {children}
          </div>
          {footer && (
            <div className="shrink-0 border-t border-zinc-100 bg-white px-6 pb-[max(env(safe-area-inset-bottom),16px)] pt-3">
              {footer}
            </div>
          )}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
