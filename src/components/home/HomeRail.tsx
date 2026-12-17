import { motion } from 'framer-motion'
import { BookOpenCheck, GraduationCap, type LucideIcon } from 'lucide-react'
import { L } from '../../lib/i18n'
import { rise } from '../../lib/motion'
import { selectToday, useAppState } from '../../lib/store'

interface Quest {
  id: string
  icon: LucideIcon
  title: string
  value: number
  goal: number
}

/** Квесты дня с текущими значениями. */
export function useQuests(): Quest[] {
  const today = useAppState(selectToday)
  return [
    { id: 'lesson', icon: GraduationCap, title: L('Пройти занятие', 'Пройти заняття'), value: today.lessons, goal: 1 },
    { id: 'cards', icon: BookOpenCheck, title: L('Выучить 10 карточек', 'Вивчити 10 карток'), value: today.cards, goal: 10 },
  ]
}

/** Правая колонка главной: план на сегодня. На узких экранах — под тропинкой. */
export function HomeRail() {
  const quests = useQuests()
  const done = quests.filter((q) => q.value >= q.goal).length

  return (
    <motion.section variants={rise} aria-labelledby="today-title" className="rounded-lg border border-line bg-white p-5">
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 id="today-title" className="text-[15px] font-semibold text-ink">
          {L('Сегодня', 'Сьогодні')}
        </h2>
        <p className="text-[12px] tabular-nums text-ink-faint">
          {done} / {quests.length}
        </p>
      </div>
      <ul className="space-y-4">
        {quests.map((q) => (
          <QuestRow key={q.id} quest={q} />
        ))}
      </ul>
    </motion.section>
  )
}

export function QuestRow({ quest }: { quest: Quest }) {
  const { icon: Icon, title, value, goal } = quest
  const shown = Math.min(value, goal)
  const complete = value >= goal
  return (
    <li className="flex items-center gap-3">
      <span
        className={`grid h-8 w-8 shrink-0 place-items-center rounded-md ${complete ? 'bg-cloud-mist text-cloud-deep' : 'bg-slate-100 text-ink-muted'}`}
      >
        <Icon className="h-4 w-4" strokeWidth={1.75} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="mb-1.5 flex items-baseline justify-between gap-3">
          <span className="truncate text-[14px] font-medium text-ink">{title}</span>
          <span className="shrink-0 text-[12px] tabular-nums text-ink-faint">
            {shown} / {goal}
          </span>
        </span>
        <span
          className="relative block h-1.5 overflow-hidden rounded-full bg-slate-200"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={goal}
          aria-valuenow={shown}
          aria-label={title}
        >
          <motion.span
            className={`absolute inset-y-0 left-0 rounded-full ${'bg-cloud-accent'}`}
            initial={false}
            animate={{ width: `${(shown / goal) * 100}%` }}
            transition={{ type: 'spring', stiffness: 160, damping: 24 }}
          />
        </span>
      </span>
    </li>
  )
}
