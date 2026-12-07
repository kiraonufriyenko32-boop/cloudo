import { motion } from 'framer-motion'
import { BookOpenCheck, Flame, Gem, GraduationCap, Zap, type LucideIcon } from 'lucide-react'
import { L, plural } from '../../lib/i18n'
import { rise } from '../../lib/motion'
import { selectStats, selectToday, useAppState } from '../../lib/store'
import { streakDays } from '../../lib/stats'
import { ChestSvg } from './Chest'

interface Quest {
  id: string
  icon: LucideIcon
  title: string
  value: number
  goal: number
}

/** Правая колонка главной: статус (серия, опыт) и «Квесты дня». На узких экранах — под тропинкой. */
export function HomeRail() {
  const stats = useAppState(selectStats)
  const today = useAppState(selectToday)
  const streak = streakDays(stats.activeDays)

  const quests: Quest[] = [
    { id: 'lesson', icon: GraduationCap, title: L('Пройди 1 подтему', 'Пройди 1 підтему'), value: today.lessons, goal: 1 },
    { id: 'xp', icon: Zap, title: L('Набери 50 XP', 'Набери 50 XP'), value: today.xp, goal: 50 },
    { id: 'cards', icon: BookOpenCheck, title: L('Выучи 10 карточек', 'Вивчи 10 карток'), value: today.cards, goal: 10 },
  ]
  const done = quests.filter((q) => q.value >= q.goal).length

  return (
    <div className="space-y-4">
      {/* Статус: серия и опыт */}
      <motion.section variants={rise} aria-label={L('Твой статус', 'Твій статус')} className="grid grid-cols-2 gap-3">
        <StatusTile
          icon={Flame}
          tone="orange"
          value={String(streak)}
          label={L(
            plural(streak, ['день подряд', 'дня подряд', 'дней подряд']),
            plural(streak, ['день поспіль', 'дні поспіль', 'днів поспіль']),
          )}
          active={streak > 0}
        />
        <StatusTile
          icon={Gem}
          tone="sky"
          value={String(stats.xp)}
          label={L('кристаллов XP', 'кристалів XP')}
          active={stats.xp > 0}
        />
      </motion.section>

      {/* Квесты дня */}
      <motion.section
        variants={rise}
        aria-labelledby="quests-title"
        className="rounded-3xl border-2 border-b-[5px] border-cloud-soft bg-white p-5"
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 id="quests-title" className="text-lg font-extrabold text-ink">
              {L('Квесты дня', 'Квести дня')}
            </h2>
            <p className="text-[13px] font-bold text-ink-faint">
              {done === quests.length
                ? L('Все выполнены — ты огонь!', 'Усі виконано — ти вогонь!')
                : L(`Выполнено ${done} из ${quests.length}`, `Виконано ${done} з ${quests.length}`)}
            </p>
          </div>
          <span className={`h-12 w-12 shrink-0 ${done === quests.length ? 'anim-wiggle' : ''}`}>
            <ChestSvg state={done === quests.length ? 'open' : 'ready'} />
          </span>
        </div>
        <ul className="space-y-4">
          {quests.map((q) => (
            <QuestRow key={q.id} quest={q} />
          ))}
        </ul>
      </motion.section>
    </div>
  )
}

const TONES = {
  orange: { icon: 'text-orange-500', bg: 'bg-orange-50', border: 'border-orange-200' },
  sky: { icon: 'text-sky-500', bg: 'bg-sky-50', border: 'border-sky-200' },
}

function StatusTile({
  icon: Icon,
  tone,
  value,
  label,
  active,
}: {
  icon: LucideIcon
  tone: keyof typeof TONES
  value: string
  label: string
  active: boolean
}) {
  const t = TONES[tone]
  return (
    <div
      className={`flex items-center gap-3 rounded-2xl border-2 border-b-[5px] px-3.5 py-3 ${active ? `${t.border} ${t.bg}` : 'border-cloud-soft bg-white'}`}
    >
      <Icon
        className={`h-8 w-8 shrink-0 ${active ? t.icon : 'text-slate-300'}`}
        strokeWidth={2.4}
        fill={active ? 'currentColor' : 'none'}
      />
      <span className="min-w-0">
        <span className="block text-[22px] font-extrabold leading-none tabular-nums text-ink">{value}</span>
        <span className="mt-1 block text-[12px] font-bold leading-tight text-ink-muted">{label}</span>
      </span>
    </div>
  )
}

function QuestRow({ quest }: { quest: Quest }) {
  const { icon: Icon, title, value, goal } = quest
  const shown = Math.min(value, goal)
  const complete = value >= goal
  return (
    <li className="flex items-center gap-3">
      <span
        className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${complete ? 'bg-amber-100 text-amber-600' : 'bg-cloud-mist text-cloud-accent'}`}
      >
        <Icon className="h-5 w-5" strokeWidth={2.5} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="mb-1.5 block truncate text-[14px] font-extrabold text-ink">{title}</span>
        <span
          className="relative block h-4 overflow-hidden rounded-full bg-slate-100"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={goal}
          aria-valuenow={shown}
          aria-label={title}
        >
          {/* Оранжево-золотой прогресс с бликом */}
          <motion.span
            className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-orange-400 to-amber-300"
            initial={false}
            animate={{ width: `${(shown / goal) * 100}%` }}
            transition={{ type: 'spring', stiffness: 160, damping: 24 }}
          >
            <span className="absolute inset-x-2 top-1 h-1 rounded-full bg-white/50" />
          </motion.span>
          <span className="absolute inset-0 grid place-items-center text-[11px] font-extrabold tabular-nums text-ink/70">
            {shown} / {goal}
          </span>
        </span>
      </span>
    </li>
  )
}
