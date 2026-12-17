import { Check, ChevronRight, Lock } from 'lucide-react'
import type { Course } from '../../lib/courses'
import { daysFromToday, formatShort } from '../../lib/dates'
import { L } from '../../lib/i18n'

interface PlanListProps {
  course: Course
  onOpen: (index: number) => void
}

/** «сегодня» / «завтра» / «19 декабря» — день занятия. */
function dayLabel(day: string | undefined, index: number): string {
  if (!day) return L(`Занятие ${index + 1}`, `Заняття ${index + 1}`)
  const n = daysFromToday(day)
  if (n === 0) return L('Сегодня', 'Сьогодні')
  if (n === 1) return L('Завтра', 'Завтра')
  return formatShort(day)
}

/** План до проверки: занятия по дням обычным списком, как страница-документ. */
export function PlanList({ course, onOpen }: PlanListProps) {
  const { subtopics, progress } = course
  const single = subtopics.length === 1

  return (
    <section aria-labelledby="plan-title">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 id="plan-title" className="text-[15px] font-semibold text-ink">
          {L('План до проверки', 'План до перевірки')}
        </h2>
        <p className="text-[13px] tabular-nums text-ink-faint">
          {single
            ? L('Всё за одно занятие', 'Усе за одне заняття')
            : L(`${Math.min(progress, subtopics.length)} из ${subtopics.length} занятий`, `${Math.min(progress, subtopics.length)} з ${subtopics.length} занять`)}
        </p>
      </div>
      <ol className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-white">
        {subtopics.map((s, i) => {
          const done = i < progress
          const active = i === progress
          const late = active && s.day !== undefined && daysFromToday(s.day) < 0
          const status = done
            ? L('Пройдено', 'Пройдено')
            : active
              ? late
                ? L('Пропущено — пройди сегодня', 'Пропущено — пройди сьогодні')
                : L('Начать', 'Почати')
              : L('Позже', 'Пізніше')
          return (
            <li key={s.id}>
              <button
                type="button"
                disabled={!done && !active}
                onClick={() => onOpen(i)}
                className={`grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3.5 text-left transition-colors ${
                  done || active ? 'hover:bg-paper' : 'cursor-default'
                }`}
              >
                <span
                  className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border text-[12px] font-medium tabular-nums ${
                    done
                      ? 'border-line bg-paper text-ink-muted'
                      : active
                        ? 'border-brand bg-brand text-white'
                        : 'border-line text-ink-faint'
                  }`}
                  aria-hidden
                >
                  {done ? <Check className="h-3.5 w-3.5" strokeWidth={2} /> : i + 1}
                </span>
                <span className="min-w-0">
                  <span className={`block text-[12px] font-medium ${late ? 'text-rose-600' : 'text-ink-faint'}`}>
                    {dayLabel(s.day, i)}
                  </span>
                  <span className={`block truncate text-[15px] font-medium ${done || active ? 'text-ink' : 'text-ink-muted'}`}>
                    {s.title}
                  </span>
                </span>
                <span
                  className={`flex shrink-0 items-center gap-1 text-[13px] font-medium ${
                    active ? 'text-cloud-deep' : 'text-ink-faint'
                  }`}
                >
                  <span className="hidden sm:inline">{status}</span>
                  <span className="sr-only sm:hidden">{status}</span>
                  {done || active ? (
                    <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
                  ) : (
                    <Lock className="h-3.5 w-3.5" strokeWidth={1.75} />
                  )}
                </span>
              </button>
            </li>
          )
        })}
      </ol>
      {progress >= subtopics.length && (
        <p className="mt-3 text-[14px] text-ink-muted">
          {L('Все занятия пройдены. Можно повторить любое перед проверкой.', 'Усі заняття пройдено. Можна повторити будь-яке перед перевіркою.')}
        </p>
      )}
    </section>
  )
}
