import { L } from '../../lib/i18n'
import { AnimatePresence, motion } from 'framer-motion'
import { CalendarDays, Clock } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { PREP_HOURS, type PrepHours } from '../../lib/courses'
import { addDays, daysFromToday, formatLong, formatRelative, fromKey, startOfToday, toKey, type DateKey } from '../../lib/dates'
import { spring } from '../../lib/motion'
import { Calendar } from './Calendar'
import { StepHeading } from './StepHeading'

interface StepDateProps {
  date: DateKey | null
  hours: PrepHours | null
  onDateChange: (key: DateKey) => void
  onHoursChange: (hours: PrepHours) => void
}

const quick = () => [
  { label: L('Завтра', 'Завтра'), days: 1 },
  { label: L('Через 3 дня', 'Через 3 дні'), days: 3 },
  { label: L('Через неделю', 'Через тиждень'), days: 7 },
]

const firstOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1)

export function StepDate({ date, hours, onDateChange, onHoursChange }: StepDateProps) {
  const tomorrow = useMemo(() => addDays(startOfToday(), 1), [])
  const [viewMonth, setViewMonth] = useState(() => firstOfMonth(date ? fromKey(date) : tomorrow))
  const isTomorrow = date !== null && daysFromToday(date) === 1
  const hoursRef = useRef<HTMLDivElement>(null)

  // Блок часов появляется внизу — плавно докручиваем к нему, чтобы он не прятался под кнопкой.
  useEffect(() => {
    if (!isTomorrow) return
    const t = window.setTimeout(() => {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      hoursRef.current?.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' })
    }, 260)
    return () => clearTimeout(t)
  }, [isTomorrow])

  const pick = (key: DateKey) => {
    onDateChange(key)
    setViewMonth(firstOfMonth(fromKey(key)))
  }

  return (
    <div>
      <StepHeading title={L('Когда день X?', 'Коли день X?')} />

      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label={L('Быстрый выбор даты', 'Швидкий вибір дати')}>
        {quick().map(({ label, days }) => {
          const key = toKey(addDays(startOfToday(), days))
          const selected = key === date
          return (
            <motion.button
              key={label}
              type="button"
              onClick={() => pick(key)}
              aria-pressed={selected}
              whileTap={{ scale: 0.94 }}
              transition={spring.snappy}
              className={`min-h-[44px] rounded-full border-2 px-4 text-[15px] font-bold transition-colors duration-200 ${
                selected
                  ? 'border-cloud-accent bg-cloud-soft text-cloud-deep'
                  : 'border-cloud-soft bg-white text-ink-muted hover:border-cloud-accent/50 hover:text-cloud-deep'
              }`}
            >
              {label}
            </motion.button>
          )
        })}
      </div>

      <Calendar value={date} minDate={tomorrow} onChange={pick} viewMonth={viewMonth} onViewMonthChange={setViewMonth} />

      <div className="mt-4 flex min-h-[24px] items-center gap-2 text-[15px] font-bold text-ink-muted" aria-live="polite">
        <CalendarDays className="h-[18px] w-[18px] shrink-0 text-cloud-accent" strokeWidth={2.4} />
        {date ? (
          <span>
            <span className="text-ink">{formatLong(date)}</span> · {formatRelative(date)}
          </span>
        ) : (
          <span>{L('Выбери дату проверки', 'Обери дату перевірки')}</span>
        )}
      </div>

      <AnimatePresence initial={false}>
        {isTomorrow && (
          <motion.section
            key="hours"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={spring.soft}
            className="overflow-hidden"
            aria-labelledby="hours-title"
          >
            <div ref={hoursRef} className="mt-5 scroll-mb-6 rounded-3xl bg-cloud-mist p-4">
              <h3 id="hours-title" className="mb-3 flex items-center gap-2 text-base font-extrabold text-ink">
                <Clock className="h-5 w-5 text-cloud-accent" strokeWidth={2.4} />
                {L('Сколько часов у тебя есть на подготовку?', 'Скільки годин у тебе є на підготовку?')}
              </h3>
              <div
                className="grid grid-cols-4 gap-2"
                role="radiogroup"
                aria-label={L('Часы на подготовку', 'Години на підготовку')}
              >
                {PREP_HOURS.map(({ value, label }) => {
                  const selected = hours === value
                  return (
                    <motion.button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => onHoursChange(value)}
                      whileTap={{ scale: 0.94 }}
                      transition={spring.snappy}
                      className={`min-h-[48px] whitespace-nowrap rounded-2xl border-2 px-1 text-[14px] font-extrabold transition-colors duration-200 ${
                        selected
                          ? 'border-cloud-accent bg-white text-cloud-deep'
                          : 'border-transparent bg-white/70 text-ink-muted hover:text-cloud-deep'
                      }`}
                    >
                      {label}
                    </motion.button>
                  )
                })}
              </div>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  )
}
