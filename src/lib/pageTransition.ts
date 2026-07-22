import { Transition, Variants } from 'framer-motion';

export type PageDirection = 'forward' | 'backward';

// Keep page transitions short and compositor-friendly so Android WebView stays near 60fps.
const pageEase = [0.22, 0.61, 0.36, 1] as const;

export const pageTransition: Transition = {
  duration: 0.28,
  ease: pageEase,
};

export const pageVariants: Variants = {
  enter: (direction: PageDirection) => ({
    x: direction === 'forward' ? '100%' : '-18%',
    opacity: 1,
    zIndex: direction === 'forward' ? 2 : 1,
  }),
  center: (direction: PageDirection) => ({
    x: 0,
    opacity: 1,
    zIndex: direction === 'forward' ? 2 : 1,
  }),
  exit: (direction: PageDirection) => ({
    x: direction === 'forward' ? '-18%' : '100%',
    opacity: 1,
    zIndex: direction === 'forward' ? 1 : 2,
  }),
};
