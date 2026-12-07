import { motion } from 'framer-motion'
import type { Course } from '../../lib/courses'
import { L } from '../../lib/i18n'
import { spring } from '../../lib/motion'
import { playSuccess } from '../../lib/sound'
import { actions } from '../../lib/store'
import { showToast } from '../../lib/toast'

export const CHEST_XP = 20

/** «Сундук награды» посреди тропинки: открывается один раз, когда пройдена половина маршрута. */
export function Chest({ course, unlocked }: { course: Course; unlocked: boolean }) {
  const claimed = Boolean(course.chestClaimed)
  const ready = unlocked && !claimed

  const open = () => {
    if (!ready) return
    playSuccess()
    actions.claimChest(course.id, CHEST_XP)
    showToast({
      tone: 'success',
      title: L('Сундук открыт!', 'Скриню відкрито!'),
      text: L(`+${CHEST_XP} XP за половину маршрута — так держать!`, `+${CHEST_XP} XP за половину маршруту — так тримати!`),
    })
  }

  const label = claimed
    ? L(`Сундук награды: открыт, +${CHEST_XP} XP`, `Скриня нагороди: відкрита, +${CHEST_XP} XP`)
    : unlocked
      ? L('Сундук награды: открыть', 'Скриня нагороди: відкрити')
      : L('Сундук награды: откроется на середине маршрута', 'Скриня нагороди: відкриється на середині маршруту')

  return (
    <div className="flex flex-col items-center gap-1.5">
      <motion.button
        type="button"
        onClick={open}
        disabled={!ready}
        aria-label={label}
        whileHover={ready ? { scale: 1.06 } : undefined}
        whileTap={ready ? { scale: 0.94 } : undefined}
        transition={spring.bouncy}
        className={`relative h-[76px] w-[84px] ${ready ? 'anim-wiggle cursor-pointer' : 'cursor-default'}`}
      >
        {ready && <span className="anim-glow absolute inset-0 rounded-full bg-amber-300/60" aria-hidden />}
        <ChestSvg state={claimed ? 'open' : unlocked ? 'ready' : 'locked'} />
      </motion.button>
      <span className={`text-[13px] font-extrabold ${ready ? 'text-amber-600' : claimed ? 'text-ink-muted' : 'text-ink-faint'}`}>
        {claimed ? `+${CHEST_XP} XP` : unlocked ? L('Открой сундук!', 'Відкрий скриню!') : L('Сундук награды', 'Скриня нагороди')}
      </span>
    </div>
  )
}

export function ChestSvg({ state }: { state: 'locked' | 'ready' | 'open' }) {
  const grey = state === 'locked'
  const wood = grey ? '#CBD5E1' : '#F59E0B'
  const woodDark = grey ? '#94A3B8' : '#B45309'
  const metal = grey ? '#E2E8F0' : '#FDE68A'
  return (
    <svg viewBox="0 0 84 76" className="relative h-full w-full overflow-visible" aria-hidden>
      <ellipse cx="42" cy="72" rx="30" ry="4" fill="#0284C7" opacity="0.1" />
      {/* корпус */}
      <rect x="10" y="34" width="64" height="36" rx="6" fill={wood} stroke={woodDark} strokeWidth="3.5" />
      <rect x="10" y="62" width="64" height="8" rx="3" fill={woodDark} opacity="0.35" />
      {state === 'open' ? (
        <>
          {/* сияние из открытого сундука */}
          <path d="M20 34 L8 6 M42 32 V2 M64 34 L76 6" stroke="#FACC15" strokeWidth="4" strokeLinecap="round" opacity="0.8" />
          <rect x="14" y="30" width="56" height="8" rx="3" fill="#FEF3C7" />
          <path
            d="M10 34 L16 16 H68 L74 34 Z"
            fill={wood}
            stroke={woodDark}
            strokeWidth="3.5"
            strokeLinejoin="round"
            transform="translate(0 -12) rotate(-8 42 30)"
          />
        </>
      ) : (
        <>
          <path d="M10 36 C10 18 74 18 74 36 Z" fill={wood} stroke={woodDark} strokeWidth="3.5" strokeLinejoin="round" />
          <rect x="34" y="30" width="16" height="16" rx="4" fill={metal} stroke={woodDark} strokeWidth="3" />
          <circle cx="42" cy="38" r="2.6" fill={woodDark} />
        </>
      )}
      <path d="M24 34 V70 M60 34 V70" stroke={woodDark} strokeWidth="3" opacity="0.6" />
    </svg>
  )
}
