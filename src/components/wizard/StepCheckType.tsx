import { L } from '../../lib/i18n'
import { motion } from 'framer-motion'
import { Check } from 'lucide-react'
import { CHECK_TYPES, type CheckType } from '../../lib/courses'
import { spring } from '../../lib/motion'
import { StepHeading } from './StepHeading'

interface StepCheckTypeProps {
  value: CheckType | null
  onChange: (value: CheckType) => void
}

export function StepCheckType({ value, onChange }: StepCheckTypeProps) {
  return (
    <div>
      <StepHeading title={L('К чему готовимся?', 'До чого готуємося?')} subtitle={L('От этого зависит формат заданий.', 'Від цього залежить формат завдань.')} />

      <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label={L('Тип проверки', 'Тип перевірки')}>
        {CHECK_TYPES.map(({ id, label, hint, icon: Icon }) => {
          const selected = value === id
          return (
            <motion.button
              key={id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(id)}
              whileTap={{ scale: 0.96 }}
              whileHover={{ y: -2 }}
              transition={spring.bouncy}
              className={`relative flex min-h-[132px] flex-col items-start justify-between rounded-3xl border-2 p-4 text-left transition-colors duration-200 ${
                selected
                  ? 'border-cloud-accent bg-cloud-soft/70'
                  : 'border-cloud-soft bg-white hover:border-cloud-accent/40'
              }`}
            >
              <span
                className={`grid h-11 w-11 place-items-center rounded-2xl transition-colors duration-200 ${
                  selected ? 'bg-white' : 'bg-cloud-mist'
                }`}
              >
                <Icon className="h-[22px] w-[22px] text-cloud-deep" strokeWidth={2.3} />
              </span>
              <span>
                <span className="block text-base font-extrabold leading-tight text-ink">{label}</span>
                <span className="mt-0.5 block text-[13px] font-semibold text-ink-muted">{hint}</span>
              </span>
              <motion.span
                className="absolute right-3 top-3 grid h-6 w-6 place-items-center rounded-full bg-cloud-accent"
                initial={false}
                animate={{ scale: selected ? 1 : 0, opacity: selected ? 1 : 0 }}
                transition={spring.bouncy}
                aria-hidden
              >
                <Check className="h-3.5 w-3.5 text-white" strokeWidth={3.5} />
              </motion.span>
            </motion.button>
          )
        })}
      </div>
    </div>
  )
}
