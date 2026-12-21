import { create } from 'zustand';

export type ToastTone = 'success' | 'error' | 'info';

export type ToastItem = {
  id: number;
  message: string;
  tone: ToastTone;
};

interface ToastStore {
  toasts: ToastItem[];
  push: (message: string, tone?: ToastTone) => void;
  dismiss: (id: number) => void;
}

let seed = 0;

export const useToastStore = create<ToastStore>((set, get) => ({
  toasts: [],
  push: (message, tone = 'success') => {
    seed += 1;
    const id = seed;
    set((state) => ({ toasts: [...state.toasts.slice(-1), { id, message, tone }] }));
    window.setTimeout(() => get().dismiss(id), 2200);
  },
  dismiss: (id) => set((state) => ({ toasts: state.toasts.filter((item) => item.id !== id) })),
}));

export const toast = (message: string, tone: ToastTone = 'success') => {
  useToastStore.getState().push(message, tone);
};
