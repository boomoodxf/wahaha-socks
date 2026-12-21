import { create } from 'zustand';

export type ConfirmTone = 'default' | 'danger';

export interface ConfirmOptions {
  title: string;
  description?: string;
  confirmText?: string;
  cancelText?: string;
  tone?: ConfirmTone;
}

interface ConfirmStore {
  open: boolean;
  options: ConfirmOptions | null;
}

export const useConfirmStore = create<ConfirmStore>(() => ({
  open: false,
  options: null,
}));

let pendingResolver: ((result: boolean) => void) | null = null;

export const confirmAction = (options: ConfirmOptions) =>
  new Promise<boolean>((resolve) => {
    pendingResolver?.(false);
    pendingResolver = resolve;
    useConfirmStore.setState({ open: true, options });
  });

export const settleConfirm = (result: boolean) => {
  useConfirmStore.setState({ open: false });
  const resolver = pendingResolver;
  pendingResolver = null;
  resolver?.(result);
};
