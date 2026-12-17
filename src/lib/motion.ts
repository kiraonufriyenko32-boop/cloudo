import type { Transition, Variants } from 'framer-motion'

/** Единые пружины Cloudo — мягкие, чуть «упругие», без резкости. */
export const spring = {
  soft: { type: 'spring', stiffness: 260, damping: 26 } satisfies Transition,
  snappy: { type: 'spring', stiffness: 420, damping: 32 } satisfies Transition,
  bouncy: { type: 'spring', stiffness: 380, damping: 34 } satisfies Transition,
}

/** Переход между экранами: направление зависит от того, в какую сторону переключили вкладку. */
export const screenVariants: Variants = {
  enter: (dir: number) => ({ opacity: 0, x: dir * 36 }),
  center: { opacity: 1, x: 0 },
  exit: (dir: number) => ({ opacity: 0, x: dir * -36 }),
}

/** Каскадное появление содержимого экрана. */
export const stagger: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06, delayChildren: 0.05 } },
}

export const rise: Variants = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: spring.soft },
}
