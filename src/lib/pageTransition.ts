import { Variants } from 'framer-motion';

export type PageDirection = 'forward' | 'backward';

const pageEase = [0.22, 0.61, 0.36, 1] as const;

export const pageTransition = {
  x: {
    duration: 0.42,
    ease: pageEase,
  },
  opacity: {
    duration: 0.24,
    ease: 'easeOut',
  },
  scale: {
    duration: 0.42,
    ease: pageEase,
  },
} as const;

export const pageVariants: Variants = {
  enter: (direction: PageDirection) => ({
    x: direction === 'forward' ? '100%' : '-14%',
    opacity: direction === 'forward' ? 1 : 0.92,
    scale: direction === 'forward' ? 1 : 0.985,
    zIndex: direction === 'forward' ? 2 : 1,
  }),
  center: (direction: PageDirection) => ({
    x: 0,
    opacity: 1,
    scale: 1,
    zIndex: direction === 'forward' ? 2 : 1,
  }),
  exit: (direction: PageDirection) => ({
    x: direction === 'forward' ? '-14%' : '100%',
    opacity: direction === 'forward' ? 0.92 : 1,
    scale: direction === 'forward' ? 0.985 : 1,
    zIndex: direction === 'forward' ? 1 : 2,
  }),
};
