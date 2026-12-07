import { L } from '../../lib/i18n'
import { AnimatePresence, motion, useAnimationControls, type Transition } from 'framer-motion'
import { Check, Play } from 'lucide-react'
import { memo } from 'react'
import { playPop } from '../../lib/sound'

/** pressing — короткая фаза «вжимания» между active и done */
export type CoinState = 'done' | 'pressing' | 'active' | 'future'

interface CoinProps {
  index: number
  title: string
  state: CoinState
  onOpen: (index: number) => void
}

const ACTIVE_SIZE = 64
const BASE_SIZE = 52

/**
 * Объём монетки — сплошная нижняя грань (box-shadow без размытия).
 * Все тени и градиенты одной структуры, чтобы Framer Motion плавно их интерполировал.
 */
const LOOK: Record<CoinState, { size: number; y: number; scale: number; background: string; boxShadow: string }> = {
  future: {
    size: BASE_SIZE,
    y: 0,
    scale: 1,
    background: 'linear-gradient(180deg, #FFFFFF 0%, #F7FBFF 50%, #F0F9FF 100%)',
    boxShadow: '0 5px 0 rgba(186,230,253,1), inset 0 2px 0 rgba(255,255,255,0.9), 0 10px 18px -10px rgba(2,132,199,0.30)',
  },
  active: {
    size: ACTIVE_SIZE,
    y: 0,
    scale: 1,
    background: 'linear-gradient(180deg, #7DD3FC 0%, #38BDF8 52%, #0EA5E9 100%)',
    boxShadow: '0 6px 0 rgba(2,132,199,1), inset 0 2px 0 rgba(255,255,255,0.45), 0 14px 24px -10px rgba(2,132,199,0.55)',
  },
  pressing: {
    size: ACTIVE_SIZE,
    y: 6,
    scale: 0.94,
    background: 'linear-gradient(180deg, #38BDF8 0%, #22B0F0 52%, #0EA5E9 100%)',
    boxShadow: '0 0px 0 rgba(2,132,199,1), inset 0 3px 6px rgba(3,72,120,0.35), 0 4px 8px -6px rgba(2,132,199,0.30)',
  },
  done: {
    size: BASE_SIZE,
    y: 5,
    scale: 1,
    background: 'linear-gradient(180deg, #E9EEF3 0%, #E6EBF1 52%, #E2E8F0 100%)',
    boxShadow: '0 0px 0 rgba(203,213,225,1), inset 0 2px 5px rgba(15,23,42,0.10), 0 0px 0px -6px rgba(2,132,199,0)',
  },
}

const TRANSITION: Record<CoinState, Transition> = {
  future: { type: 'spring', stiffness: 380, damping: 22 },
  active: { type: 'spring', stiffness: 320, damping: 20 },
  // Вжатие — быстрое и плотное, как защёлка.
  pressing: { type: 'spring', stiffness: 700, damping: 32 },
  // После вжатия цвет «остывает» спокойно.
  done: { type: 'spring', stiffness: 260, damping: 28, background: { duration: 0.5 }, boxShadow: { duration: 0.35 } },
}

export const Coin = memo(function Coin({ index, title, state, onOpen }: CoinProps) {
  const look = LOOK[state]
  const wiggle = useAnimationControls()
  const glowing = state === 'active'

  const label =
    state === 'future'
      ? L(`Подтема ${index + 1}: ${title} — откроется позже`, `Підтема ${index + 1}: ${title} — відкриється пізніше`)
      : state === 'active'
        ? L(`Подтема ${index + 1}: ${title} — текущая, начать`, `Підтема ${index + 1}: ${title} — поточна, почати`)
        : L(`Подтема ${index + 1}: ${title} — пройдена, повторить`, `Підтема ${index + 1}: ${title} — пройдена, повторити`)

  const handleClick = () => {
    if (state === 'pressing') return
    playPop()
    if (state === 'future') {
      void wiggle.start({ x: [0, -6, 6, -3, 3, 0], transition: { duration: 0.4 } })
      return
    }
    onOpen(index)
  }

  return (
    <motion.div animate={wiggle}>
      {/* Коробка ровно по размеру лица монетки: свечение центрируется по ней, а не по грани */}
      <motion.div
        className="relative"
        initial={false}
        animate={{ width: look.size, height: look.size }}
        transition={TRANSITION[state]}
      >
        <AnimatePresence>
          {glowing && (
            <motion.span
              key="glow"
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.6 }}
              transition={{ type: 'spring', stiffness: 200, damping: 22 }}
              aria-hidden
            >
              <span
                className="absolute -inset-5 rounded-full"
                style={{
                  background:
                    'radial-gradient(circle, rgba(56,189,248,0.26) 0%, rgba(56,189,248,0.10) 45%, rgba(56,189,248,0) 70%)',
                }}
              />
              <span className="anim-glow absolute inset-0 rounded-full border-2 border-cloud-accent/50" />
              <span
                className="anim-glow absolute inset-0 rounded-full border-2 border-cloud-accent/50"
                style={{ ['--glow-delay' as string]: '1.3s' }}
              />
            </motion.span>
          )}
        </AnimatePresence>

        <motion.button
          type="button"
          onClick={handleClick}
          aria-label={label}
          title={title}
          initial={false}
          animate={{ y: look.y, scale: look.scale, background: look.background, boxShadow: look.boxShadow }}
          whileHover={
            state === 'active' ? { scale: 1.06 } : state === 'future' ? { y: -2 } : state === 'done' ? { scale: 1.05 } : undefined
          }
          whileTap={
            state === 'active'
              ? { scale: 0.96, y: 4, boxShadow: LOOK.pressing.boxShadow }
              : state === 'future'
                ? { y: 4, boxShadow: LOOK.done.boxShadow }
                : undefined
          }
          transition={TRANSITION[state]}
          className={`relative grid h-full w-full place-items-center rounded-full ${
            state === 'future' ? 'ring-2 ring-inset ring-cloud-soft' : ''
          } ${state === 'pressing' ? 'cursor-default' : ''}`}
        >
          {(state === 'active' || state === 'pressing') && (
            <Play className="ml-0.5 h-6 w-6 text-white drop-shadow-sm" strokeWidth={2.5} fill="currentColor" />
          )}
          {state === 'done' && (
            <motion.span initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.1 }}>
              <Check className="h-5 w-5 text-slate-400" strokeWidth={3} />
            </motion.span>
          )}
          {state === 'future' && <span className="text-base font-extrabold tabular-nums text-cloud-accent/80">{index + 1}</span>}
        </motion.button>
      </motion.div>
    </motion.div>
  )
})
