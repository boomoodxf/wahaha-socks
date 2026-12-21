import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const MAX_STOCK = 999999;

/** Normalizes any stored/imported stock value into a non-negative integer. */
export const normalizeStock = (value: unknown) => {
  const parsed =
    typeof value === 'number' ? value : Number.parseInt(String(value ?? '').trim(), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return Math.min(MAX_STOCK, Math.floor(parsed));
};
