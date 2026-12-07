import { L } from '../../lib/i18n'
import { motion } from 'framer-motion'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { formatLong, monthNames, weekdaysShort, toKey, type DateKey } from '../../lib/dates'
import { spring } from '../../lib/motion'

interface CalendarProps {
  value: DateKey | null
  minDate: Date
  /** Сколько месяцев вперёд можно листать от месяца minDate */
  monthsAhead?: number
  onChange: (key: DateKey) => void
  /** Внешний «якорь» месяца — быстрые кнопки переключают отображаемый месяц */
  viewMonth: Date
  onViewMonthChange: (month: Date) => void
}

const monthIndex = (d: Date) => d.getFullYear() * 12 + d.getMonth()

export function Calendar({
  value,
  minDate,
  monthsAhead = 12,
  onChange,
  viewMonth,
  onViewMonthChange,
}: CalendarProps) {
  const [dir, setDir] = useState(1)
  const minKey = toKey(minDate)
  const todayKey = toKey(new Date())

  const canPrev = monthIndex(viewMonth) > monthIndex(minDate)
  const canNext = monthIndex(viewMonth) < monthIndex(minDate) + monthsAhead

  const cells = useMemo(() => {
    const y = viewMonth.getFullYear()
    const m = viewMonth.getMonth()
    const lead = (new Date(y, m, 1).getDay() + 6) % 7 // понедельник — первый день
    const total = new Date(y, m + 1, 0).getDate()
    const out: (DateKey | null)[] = Array.from({ length: lead }, () => null)
    for (let d = 1; d <= total; d++) out.push(toKey(new Date(y, m, d)))
    return out
  }, [viewMonth])

  const shift = (delta: number) => {
    setDir(delta)
    onViewMonthChange(new Date(viewMonth.getFullYear(), viewMonth.getMonth() + delta, 1))
  }

  return (
    <div className="rounded-3xl border-2 border-cloud-soft bg-white p-3 sm:p-4">
      <div className="mb-2 flex items-center justify-between">
        <NavButton label={L('Предыдущий месяц', 'Попередній місяць')} disabled={!canPrev} onClick={() => shift(-1)}>
          <ChevronLeft className="h-5 w-5" strokeWidth={2.6} />
        </NavButton>
        <motion.p
          key={monthIndex(viewMonth)}
          initial={{ opacity: 0, x: dir * 12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={spring.snappy}
          className="text-base font-extrabold text-ink"
          aria-live="polite"
        >
          {monthNames()[viewMonth.getMonth()]} {viewMonth.getFullYear()}
        </motion.p>
        <NavButton label={L('Следующий месяц', 'Наступний місяць')} disabled={!canNext} onClick={() => shift(1)}>
          <ChevronRight className="h-5 w-5" strokeWidth={2.6} />
        </NavButton>
      </div>

      <div className="grid grid-cols-7 text-center" aria-hidden>
        {weekdaysShort().map((d, i) => (
          <span key={d} className={`py-1.5 text-[12px] font-bold ${i > 4 ? 'text-cloud-accent' : 'text-ink-faint'}`}>
            {d}
          </span>
        ))}
      </div>

      <motion.div
        key={monthIndex(viewMonth)}
        initial={{ opacity: 0, x: dir * 16 }}
        animate={{ opacity: 1, x: 0 }}
        transition={spring.soft}
        className="grid grid-cols-7 gap-y-1"
      >
        {cells.map((key, i) => {
          if (!key) return <span key={`blank-${i}`} />
          const disabled = key < minKey
          const selected = key === value
          const isToday = key === todayKey
          const day = Number(key.slice(8))
          return (
            <button
              key={key}
              type="button"
              disabled={disabled}
              onClick={() => onChange(key)}
              aria-pressed={selected}
              aria-label={formatLong(key)}
              className="relative mx-auto grid h-11 w-11 place-items-center rounded-2xl text-[15px] font-bold disabled:cursor-default"
            >
              {selected && (
                <motion.span
                  layoutId="calendar-selected"
                  className="absolute inset-0.5 rounded-2xl bg-cloud-accent shadow-button"
                  transition={spring.bouncy}
                />
              )}
              <span
                className={`relative tabular-nums ${
                  selected
                    ? 'text-white'
                    : disabled
                      ? 'text-ink-faint/40'
                      : 'text-ink hover:text-cloud-deep'
                }`}
              >
                {day}
              </span>
              {isToday && !selected && (
                <span className="absolute bottom-1.5 h-1 w-1 rounded-full bg-ink-faint/50" aria-hidden />
              )}
            </button>
          )
        })}
      </motion.div>
    </div>
  )
}

function NavButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string
  disabled: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <motion.button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      whileTap={disabled ? undefined : { scale: 0.9 }}
      transition={spring.snappy}
      className="grid h-11 w-11 place-items-center rounded-2xl bg-cloud-mist text-cloud-deep transition-opacity disabled:opacity-30"
    >
      {children}
    </motion.button>
  )
}
