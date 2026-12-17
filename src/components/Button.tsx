import { motion, type HTMLMotionProps } from 'framer-motion'
import { playPop } from '../lib/sound'

type Variant = 'primary' | 'soft' | 'success' | 'danger'

interface ButtonProps extends HTMLMotionProps<'button'> {
  variant?: Variant
}

const styles: Record<Variant, string> = {
  primary: 'bg-cloud-accent text-white enabled:hover:bg-cloud-deep',
  soft: 'border border-line bg-white text-ink enabled:hover:bg-slate-100',
  success: 'bg-emerald-400 text-white enabled:hover:bg-emerald-500',
  danger: 'bg-rose-400 text-white enabled:hover:bg-rose-500',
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
      className={`btn-3d inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md px-5 text-[15px] font-medium disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 ${styles[variant]} ${className}`}
      {...rest}
    >
      {children}
    </motion.button>
  )
}
