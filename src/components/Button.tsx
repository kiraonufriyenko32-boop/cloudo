import { motion, type HTMLMotionProps } from 'framer-motion'
import { spring } from '../lib/motion'
import { playPop } from '../lib/sound'

type Variant = 'primary' | 'soft'

interface ButtonProps extends HTMLMotionProps<'button'> {
  variant?: Variant
}

const styles: Record<Variant, string> = {
  primary: 'bg-cloud-accent text-white shadow-button enabled:hover:bg-[#2FB3EE]',
  soft: 'bg-cloud-soft text-cloud-deep enabled:hover:bg-[#D3ECFC]',
}

export function Button({ variant = 'primary', className = '', disabled, children, onClick, ...rest }: ButtonProps) {
  return (
    <motion.button
      type="button"
      disabled={disabled}
      onClick={(e) => {
        playPop()
        onClick?.(e)
      }}
      whileHover={disabled ? undefined : { y: -2 }}
      whileTap={disabled ? undefined : { scale: 0.96, y: 0 }}
      transition={spring.bouncy}
      className={`inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl px-6 text-base font-extrabold transition-[background-color,opacity,box-shadow] duration-200 disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none ${styles[variant]} ${className}`}
      {...rest}
    >
      {children}
    </motion.button>
  )
}
