import { L } from '../../lib/i18n'
import { AnimatePresence, motion } from 'framer-motion'
import type { CSSProperties } from 'react'
import { GRADE_MAX, GRADE_MIN, gradeHint } from '../../lib/courses'
import { spring } from '../../lib/motion'
import { StepHeading } from './StepHeading'

interface StepGradeProps {
  value: number
  onChange: (value: number) => void
}

const TICKS = Array.from({ length: GRADE_MAX - GRADE_MIN + 1 }, (_, i) => i + GRADE_MIN)

export function StepGrade({ value, onChange }: StepGradeProps) {
  const fill = ((value - GRADE_MIN) / (GRADE_MAX - GRADE_MIN)) * 100
  const hint = gradeHint(value)

  return (
    <div>
      <StepHeading
        title={L('На какую оценку метим?', 'На яку оцінку цілимося?')}
        subtitle={L('По 12-балльной шкале.', 'За 12-бальною шкалою.')}
      />

      <div className="flex flex-col items-center rounded-xl bg-cloud-mist px-5 pb-6 pt-7">
        <div className="relative grid h-24 w-24 place-items-center rounded-full bg-white shadow-soft">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={value}
              className="text-5xl font-semibold tabular-nums text-cloud-deep"
              initial={{ y: 14, opacity: 0, scale: 0.8 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: -14, opacity: 0, scale: 0.8 }}
              transition={spring.bouncy}
            >
              {value}
            </motion.span>
          </AnimatePresence>
        </div>
        <p className="mt-2 text-[13px] font-medium text-ink-faint">
          {L('из', 'з')} {GRADE_MAX}
        </p>

        <div className="mt-6 w-full">
          <label htmlFor="grade" className="sr-only">
            {L('Целевая оценка', 'Цільова оцінка')}
          </label>
          <input
            id="grade"
            type="range"
            min={GRADE_MIN}
            max={GRADE_MAX}
            step={1}
            value={value}
            onChange={(e) => onChange(Number(e.target.value))}
            aria-valuetext={L(`${value} из ${GRADE_MAX}`, `${value} з ${GRADE_MAX}`)}
            className="cloud-range"
            style={{ '--fill': `${fill}%` } as CSSProperties}
          />
          <div className="mt-1 flex justify-between px-[6px]" aria-hidden>
            {TICKS.map((t) => (
              <span
                key={t}
                className={`w-4 text-center text-[11px] font-medium tabular-nums transition-colors ${
                  t === value ? 'text-cloud-deep' : t < value ? 'text-cloud-accent/70' : 'text-ink-faint/60'
                }`}
              >
                {t}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-5 min-h-[56px]" aria-live="polite">
        <AnimatePresence mode="wait" initial={false}>
          <motion.p
            key={hint}
            className="text-center text-base font-medium leading-snug text-ink [text-wrap:balance]"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
          >
            {hint}
          </motion.p>
        </AnimatePresence>
      </div>
    </div>
  )
}
