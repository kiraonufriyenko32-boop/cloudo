import { motion } from 'framer-motion'
import { rise } from '../lib/motion'

interface ScreenTitleProps {
  eyebrow?: string
  title: string
}

export function ScreenTitle({ eyebrow, title }: ScreenTitleProps) {
  return (
    <motion.div variants={rise} className="mb-6 border-b border-line pb-5">
      {eyebrow && <p className="mb-1.5 text-[13px] font-medium text-ink-muted">{eyebrow}</p>}
      <h1 className="text-[32px] font-semibold leading-[1.1] tracking-tight text-ink [text-wrap:balance]">{title}</h1>
    </motion.div>
  )
}
