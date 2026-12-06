import { motion } from 'framer-motion'
import { rise } from '../lib/motion'

interface ScreenTitleProps {
  eyebrow?: string
  title: string
}

export function ScreenTitle({ eyebrow, title }: ScreenTitleProps) {
  return (
    <motion.div variants={rise} className="mb-6">
      {eyebrow && <p className="mb-1 text-[15px] font-bold text-cloud-accent">{eyebrow}</p>}
      <h1 className="text-[32px] font-extrabold leading-[1.1] tracking-tight text-ink [text-wrap:balance]">
        {title}
      </h1>
    </motion.div>
  )
}
