import { L } from '../lib/i18n'
import { motion } from 'framer-motion'
import { CircleCheck, Cloud, Flame, Layers, Target, type LucideIcon } from 'lucide-react'
import { ScreenTitle } from '../components/ScreenTitle'
import { splitTitle } from '../lib/courses'
import { plural } from '../lib/dates'
import { rise, spring } from '../lib/motion'
import { courseTotals, streakDays } from '../lib/stats'
import { selectCourses, selectStats, useAppState } from '../lib/store'

export function ProfileScreen() {
  const courses = useAppState(selectCourses)
  const stats = useAppState(selectStats)
  const totals = courseTotals(courses)
  const streak = streakDays(stats.activeDays)

  const cards: { icon: LucideIcon; label: string; value: string; hint: string }[] = [
    {
      icon: CircleCheck,
      label: L('Пройдено подтем', 'Пройдено підтем'),
      value: String(totals.done),
      hint: L(`из ${totals.total} на всех тропинках`, `із ${totals.total} на всіх стежках`),
    },
    {
      icon: Layers,
      label: L('Выучено карточек', 'Вивчено карток'),
      value: String(stats.learned.length),
      hint: L('отвечено «Знаю!»', 'відповідь «Знаю!»'),
    },
    {
      icon: Flame,
      label: L('Серия дней', 'Серія днів'),
      value: `${streak} ${plural(streak, L('день', 'день'), L('дня', 'дні'), L('дней', 'днів'))}`,
      hint: streak > 0 ? L('подряд с уроками', 'поспіль з уроками') : L('начни сегодня', 'почни сьогодні'),
    },
    {
      icon: Target,
      label: L('Общий прогресс', 'Загальний прогрес'),
      value: `${totals.percent}%`,
      hint: L('по всем курсам', 'за всіма курсами'),
    },
  ]

  return (
    <>
      <ScreenTitle eyebrow={L('Это ты', 'Це ти')} title={L('Профиль', 'Профіль')} />

      <motion.div variants={rise} className="flex items-center gap-4 rounded-3xl bg-cloud-mist p-5">
        <span
          className="grid h-16 w-16 shrink-0 place-items-center rounded-full"
          style={{ background: 'radial-gradient(circle at 32% 26%, #F0F9FF 0%, #7DD3FC 30%, #38BDF8 70%, #0EA5E9 100%)' }}
        >
          <Cloud className="h-8 w-8 text-white" strokeWidth={2.2} fill="currentColor" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-xl font-extrabold text-ink">{L('Ученик Cloudo', 'Учень Cloudo')}</p>
          <p className="text-[15px] font-semibold text-ink-muted">
            {stats.xp} XP · {stats.minutes}{' '}
            {plural(stats.minutes, L('минута', 'хвилина'), L('минуты', 'хвилини'), L('минут', 'хвилин'))} {L('учёбы', 'навчання')}
          </p>
        </div>
      </motion.div>

      <motion.ul variants={rise} className="mt-4 grid grid-cols-2 gap-3">
        {cards.map(({ icon: Icon, label, value, hint }) => (
          <li key={label} className="flex flex-col rounded-3xl border-2 border-cloud-soft bg-white p-4">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-cloud-mist">
              <Icon className="h-5 w-5 text-cloud-accent" strokeWidth={2.4} />
            </span>
            <motion.span
              key={value}
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={spring.bouncy}
              className="mt-3 whitespace-nowrap text-[26px] font-extrabold tabular-nums leading-none text-ink"
            >
              {value}
            </motion.span>
            <span className="mt-1.5 text-[14px] font-extrabold text-ink">{label}</span>
            <span className="text-[13px] font-semibold text-ink-faint">{hint}</span>
          </li>
        ))}
      </motion.ul>

      {courses.length > 0 && (
        <motion.section variants={rise} className="mt-8" aria-labelledby="by-course">
          <h2 id="by-course" className="mb-3 text-lg font-extrabold text-ink">
            {L('По курсам', 'За курсами')}
          </h2>
          <ul className="space-y-3">
            {courses.map((c) => {
              const { subject, topic } = splitTitle(c.title)
              const pct = Math.round((c.progress / c.subtopics.length) * 100)
              return (
                <li key={c.id} className="rounded-2xl bg-cloud-mist/70 px-4 py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-[15px] font-extrabold text-ink">
                      {subject}
                      {topic && <span className="font-semibold text-ink-muted"> · {topic}</span>}
                    </span>
                    <span className="shrink-0 text-[13px] font-extrabold tabular-nums text-cloud-deep">
                      {c.progress}/{c.subtopics.length}
                    </span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-white">
                    <div
                      className="h-full rounded-full bg-cloud-accent transition-[width] duration-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </li>
              )
            })}
          </ul>
        </motion.section>
      )}
    </>
  )
}
