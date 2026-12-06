import { motion } from 'framer-motion'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { rise } from '../lib/motion'

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  description: string
  action?: ReactNode
  compact?: boolean
}

/** Пустое состояние в едином стиле: «облачная» иллюстрация + заголовок + пояснение. */
export function EmptyState({ icon: Icon, title, description, action, compact }: EmptyStateProps) {
  return (
    <motion.div
      variants={rise}
      className={`flex flex-col items-center text-center ${compact ? 'py-8' : 'py-12'}`}
    >
      <div className="relative mb-6 grid h-28 w-28 place-items-center">
        <span className="absolute inset-0 rounded-full bg-cloud-mist" />
        <span className="absolute inset-4 rounded-full bg-cloud-soft" />
        <motion.span
          className="absolute -right-1 top-3 h-4 w-7 rounded-full bg-cloud-soft"
          animate={{ y: [0, -5, 0] }}
          transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
          aria-hidden
        />
        <motion.span
          className="absolute -left-2 bottom-5 h-3 w-5 rounded-full bg-cloud-soft"
          animate={{ y: [0, 4, 0] }}
          transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut', delay: 0.6 }}
          aria-hidden
        />
        <span className="relative grid h-12 w-12 place-items-center rounded-2xl bg-white shadow-soft">
          <Icon className="h-6 w-6 text-cloud-accent" strokeWidth={2.4} />
        </span>
      </div>
      <h3 className="text-lg font-extrabold text-ink">{title}</h3>
      <p className="mt-1.5 max-w-[30ch] text-[15px] leading-relaxed text-ink-muted">{description}</p>
      {action && <div className="mt-6">{action}</div>}
    </motion.div>
  )
}
