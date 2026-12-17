import { Flame } from 'lucide-react'
import { L } from '../lib/i18n'
import { streakOf } from '../lib/stats'
import { selectStats, useAppState } from '../lib/store'

/** Серия занятий — единственный счётчик в шапке. */
export function StatBar({ className = '' }: { className?: string }) {
  const streak = streakOf(useAppState(selectStats))
  return (
    <p
      className={`flex items-center gap-1.5 text-[13px] font-medium tabular-nums text-ink-muted ${className}`}
      aria-label={L(`Дней подряд: ${streak}`, `Днів поспіль: ${streak}`)}
    >
      <Flame className="h-4 w-4" strokeWidth={1.75} />
      {streak}
    </p>
  )
}
