import { CalendarDays, Check, ChevronRight, Loader2 } from 'lucide-react'
import { aheadIndices } from '../../lib/aiQueue'
import { nextIndex, type Course } from '../../lib/courses'
import { daysFromToday, formatRelative, formatShort } from '../../lib/dates'
import { L } from '../../lib/i18n'

interface PlanListProps {
  course: Course
  onOpen: (index: number) => void
}

/** «Сегодня · 17 декабря» / «Завтра · 18 декабря» / «19 декабря» — день занятия. */
function dayLabel(day: string | undefined, index: number): string {
  if (!day) return L(`Занятие ${index + 1}`, `Заняття ${index + 1}`)
  const n = daysFromToday(day)
  const date = formatShort(day)
  if (n === 0) return L(`Сегодня · ${date}`, `Сьогодні · ${date}`)
  if (n === 1) return L(`Завтра · ${date}`, `Завтра · ${date}`)
  return date
}

/** «17 — 23 декабря» — весь период подготовки (одно занятие — его день). */
function spanLabel(course: Course): string | null {
  const days = course.subtopics.map((s) => s.day).filter((d): d is string => Boolean(d))
  if (days.length === 0) return null
  return days.length === 1 ? formatShort(days[0]) : `${formatShort(days[0])} — ${formatShort(days[days.length - 1])}`
}

/**
 * План до проверки: занятия по дням. Расписание видно целиком, а пройти можно любое
 * занятие раньше его дня — сайт не держит ученика, если он хочет идти быстрее.
 */
export function PlanList({ course, onOpen }: PlanListProps) {
  const { subtopics, progress } = course
  const single = subtopics.length === 1
  const next = nextIndex(course)
  const span = spanLabel(course)
  const preparingNow = new Set(aheadIndices(course))

  return (
    <section aria-labelledby="plan-title">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="plan-title" className="text-[15px] font-semibold text-ink">
          {L('План до проверки', 'План до перевірки')}
        </h2>
        <p className="text-[13px] tabular-nums text-ink-faint">
          {single
            ? L('Всё за одно занятие', 'Усе за одне заняття')
            : L(`${progress} из ${subtopics.length} занятий`, `${progress} з ${subtopics.length} занять`)}
        </p>
      </div>
      {span && (
        <p className="mb-3 flex items-start gap-1.5 text-[13px] text-ink-muted">
          <CalendarDays className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
          {L(
            `Расписание: ${span}, проверка ${formatShort(course.examDate)} (${formatRelative(course.examDate)}).${single ? '' : ' Хочешь быстрее — проходи следующие занятия раньше.'}`,
            `Розклад: ${span}, перевірка ${formatShort(course.examDate)} (${formatRelative(course.examDate)}).${single ? '' : ' Хочеш швидше — проходь наступні заняття раніше.'}`,
          )}
        </p>
      )}
      <ol className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-white">
        {subtopics.map((s, i) => {
          const done = Boolean(s.done)
          const current = i === next
          const n = s.day === undefined ? 0 : daysFromToday(s.day)
          const late = !done && n < 0
          const ahead = !done && !current && n > 0
          // Claude готовит это занятие заранее; остальные напишутся, когда до них дойдёшь.
          const preparing = preparingNow.has(i)
          const status = done
            ? L('Пройдено', 'Пройдено')
            : late
              ? L('Пропущено — пройди сегодня', 'Пропущено — пройди сьогодні')
              : current
                ? L('Начать', 'Почати')
                : ahead
                  ? L('Пройти раньше', 'Пройти раніше')
                  : L('Начать', 'Почати')
          const shown = preparing ? L('Готовится…', 'Готується…') : status
          return (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => onOpen(i)}
                aria-label={`${dayLabel(s.day, i)}. ${s.title}. ${shown}`}
                className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-paper"
              >
                <span
                  className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border text-[12px] font-medium tabular-nums ${
                    done
                      ? 'border-line bg-paper text-ink-muted'
                      : current
                        ? 'border-brand bg-brand text-white'
                        : 'border-line text-ink-muted'
                  }`}
                  aria-hidden
                >
                  {done ? <Check className="h-3.5 w-3.5" strokeWidth={2} /> : i + 1}
                </span>
                <span className="min-w-0">
                  <span className={`block text-[12px] font-medium ${late ? 'text-rose-600' : 'text-ink-faint'}`}>
                    {dayLabel(s.day, i)}
                  </span>
                  <span className={`block truncate text-[15px] font-medium ${done ? 'text-ink-muted' : 'text-ink'}`}>
                    {s.title}
                  </span>
                </span>
                <span
                  className={`flex shrink-0 items-center gap-1 text-[13px] font-medium ${
                    current || late ? 'text-cloud-deep' : 'text-ink-faint'
                  }`}
                  aria-hidden
                >
                  <span className="hidden sm:inline">{shown}</span>
                  {preparing ? (
                    <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
                  ) : (
                    <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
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
