import type { Transition, Variants } from 'framer-motion'

/** Единые пружины Cloudo — мягкие, чуть «упругие», без резкости. */
export const spring = {
  soft: { type: 'spring', stiffness: 260, damping: 26 } satisfies Transition,
  snappy: { type: 'spring', stiffness: 420, damping: 32 } satisfies Transition,
  bouncy: { type: 'spring', stiffness: 380, damping: 18 } satisfies Transition,
}

/** Переход между экранами: направление зависит от того, в какую сторону переключили вкладку. */
export const screenVariants: Variants = {
  enter: (dir: number) => ({ opacity: 0, x: dir * 28, scale: 0.99 }),
  center: { opacity: 1, x: 0, scale: 1 },
  exit: (dir: number) => ({ opacity: 0, x: dir * -28, scale: 0.99 }),
}

/** Каскадное появление содержимого экрана. */
export const stagger: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06, delayChildren: 0.05 } },
}

export const rise: Variants = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: spring.soft },
}
