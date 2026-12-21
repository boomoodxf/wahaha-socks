import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, Check, Info } from 'lucide-react';
import { useToastStore } from '@/lib/toast';

export function Toaster() {
  const toasts = useToastStore((state) => state.toasts);

  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-[90] flex flex-col-reverse items-center gap-2 px-6"
      style={{ bottom: 'calc(max(env(safe-area-inset-bottom), 16px) + 88px)' }}
      aria-live="polite"
    >
      <AnimatePresence initial={false}>
        {toasts.map((item) => (
          <motion.div
            key={item.id}
            layout
            initial={{ opacity: 0, y: 16, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.94 }}
            transition={{ duration: 0.2, ease: [0.22, 0.61, 0.36, 1] }}
            className="pointer-events-auto flex max-w-full items-center gap-2 rounded-full bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white shadow-[0_12px_30px_-8px_rgba(0,0,0,0.45)] gpu-layer"
          >
            {item.tone === 'success' && <Check size={16} className="shrink-0 text-emerald-400" />}
            {item.tone === 'error' && <AlertCircle size={16} className="shrink-0 text-red-400" />}
            {item.tone === 'info' && <Info size={16} className="shrink-0 text-sky-400" />}
            <span className="truncate">{item.message}</span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
