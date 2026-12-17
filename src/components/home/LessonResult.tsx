import { L } from '../../lib/i18n'
import { AnimatePresence, motion, useAnimationControls } from 'framer-motion'
import { Check, Clock, Target, X, Zap } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { getTabIconRect } from '../../lib/events'
import { spring } from '../../lib/motion'
import { playSuccess } from '../../lib/sound'
import { Button } from '../Button'

/** Длительность полёта карточки, с */
const FLY_S = 0.25

export interface LessonResultData {
  subtopicTitle: string
  minutes: number
  xp: number
  /** Доля заданий без ошибок, % */
  accuracy: number
  gems: number
}

interface LessonResultProps {
  result: LessonResultData | null
  /** Карточка долетела до «Главной» */
  onLanded: () => void
}

/**
 * Карточка итогов урока. «Продолжить» / крестик → карточка сжимается и по дуге
 * улетает в иконку «Главная» нижней панели.
 */
export function LessonResult({ result, onLanded }: LessonResultProps) {
  return createPortal(
    <AnimatePresence>{result && <ResultCard key="result" result={result} onLanded={onLanded} />}</AnimatePresence>,
    document.body,
  )
}

function ResultCard({ result, onLanded }: { result: LessonResultData; onLanded: () => void }) {
  const card = useAnimationControls()
  const cardRef = useRef<HTMLDivElement>(null)
  const [flying, setFlying] = useState(false)
  const flyingRef = useRef(false)

  useEffect(() => {
    playSuccess()
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    cardRef.current?.focus()
    return () => {
      document.body.style.overflow = prev
    }
  }, [])

  const flyHome = async () => {
    if (flyingRef.current) return
    flyingRef.current = true
    setFlying(true)
    const from = cardRef.current?.getBoundingClientRect()
    const to = getTabIconRect('home')
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (!from || !to || reduce) {
      await card.start({ opacity: 0, scale: 0.9, transition: { duration: 0.2 } })
      onLanded()
      return
    }

    // Прицел: центр карточки → центр иконки «Главная», пиксель в пиксель.
    // scale сжимает карточку вокруг её центра, поэтому центр приходит ровно в цель.
    const dx = to.left + to.width / 2 - (from.left + from.width / 2)
    const dy = to.top + to.height / 2 - (from.top + from.height / 2)

    /*
     * Парабола из двух независимых кривых:
     * X = 2t − t² (ease-out): карточка сразу уходит влево почти горизонтально и к концу замедляется;
     * Y = t² (ease-in): вниз сначала едва-едва, а к концу всё быстрее — «падает» в домик.
     * Вместе это точная парабола: касательная в начале горизонтальна, в конце — смотрит вниз,
     * без изломов (в отличие от ключевых точек). Кривые Безье ниже — точные квадратичные.
     */
    await card.start({
      x: dx,
      y: dy,
      rotate: 0,
      scale: [1, 0.55, 0.08],
      opacity: [1, 1, 0],
      transition: {
        x: { duration: FLY_S, ease: [1 / 3, 2 / 3, 2 / 3, 1] },
        y: { duration: FLY_S, ease: [1 / 3, 0, 2 / 3, 1 / 3] },
        rotate: { duration: 0 },
        scale: { duration: FLY_S, times: [0, 0.38, 1], ease: ['easeOut', 'easeIn'] },
        opacity: { duration: FLY_S, times: [0, 0.85, 1], ease: 'linear' },
      },
    })
    onLanded()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      void flyHome()
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-5">
      <motion.div
        className="absolute inset-0 bg-sky-950/25"
        initial={{ opacity: 0 }}
        animate={{ opacity: flying ? 0 : 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: flying ? 0.5 : 0.2 }}
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.85, y: 24 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={spring.bouncy}
      >
        <motion.div
          ref={cardRef}
          animate={card}
          role="dialog"
          aria-modal="true"
          aria-labelledby="result-title"
          tabIndex={-1}
          onKeyDown={onKeyDown}
          style={{ rotate: 0, willChange: 'transform, opacity' }}
          className="relative w-[min(400px,calc(100vw-40px))] rounded-xl border border-line bg-white p-6 text-center outline-hidden"
        >
          <motion.button
            type="button"
            onClick={() => void flyHome()}
            aria-label={L('Закрыть', 'Закрити')}
            whileTap={{ scale: 0.9 }}
            transition={spring.snappy}
            className="absolute right-4 top-4 grid h-11 w-11 place-items-center rounded-lg bg-cloud-mist text-ink-muted hover:text-cloud-deep"
          >
            <X className="h-5 w-5" strokeWidth={1.75} />
          </motion.button>

          <div className="relative mx-auto mb-5 mt-2 grid h-20 w-20 place-items-center">
            <motion.span
              className="absolute inset-0 rounded-full bg-cloud-soft"
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ ...spring.bouncy, delay: 0.05 }}
            />
            <motion.span
              className="relative grid h-14 w-14 place-items-center rounded-full bg-cloud-accent shadow-button"
              initial={{ scale: 0, rotate: -30 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ ...spring.bouncy, delay: 0.15 }}
            >
              <Check className="h-7 w-7 text-white" strokeWidth={3.5} />
            </motion.span>
          </div>

          <h2 id="result-title" className="text-2xl font-semibold tracking-tight text-ink">
            {L('Занятие пройдено', 'Заняття пройдено')}
          </h2>
          <p className="mx-auto mt-1 max-w-[26ch] truncate text-[15px] font-medium text-cloud-deep">{result.subtopicTitle}</p>

          <div className="mt-6 grid grid-cols-3 gap-2.5">
            <Stat
              tone="amber"
              icon={<Zap className="h-5 w-5" strokeWidth={1.75} fill="currentColor" />}
              value={`${result.xp}`}
              label={L('Всего XP', 'Усього XP')}
              delay={0.25}
            />
            <Stat
              tone="emerald"
              icon={<Target className="h-5 w-5" strokeWidth={1.75} />}
              value={`${result.accuracy}%`}
              label={result.accuracy === 100 ? L('Идеально', 'Ідеально') : L('Точность', 'Точність')}
              delay={0.33}
            />
            <Stat
              tone="sky"
              icon={<Clock className="h-5 w-5" strokeWidth={1.75} />}
              value={L(`${result.minutes} мин`, `${result.minutes} хв`)}
              label={L('Время', 'Час')}
              delay={0.41}
            />
          </div>

          <Button className="mt-5 w-full" onClick={() => void flyHome()}>
            {L('Продолжить', 'Продовжити')}
          </Button>
        </motion.div>
      </motion.div>
    </div>
  )
}

const STAT_TONES = {
  amber: 'border-amber-400 bg-amber-400 text-amber-600',
  emerald: 'border-emerald-400 bg-emerald-400 text-emerald-500',
  sky: 'border-sky-400 bg-sky-400 text-sky-500',
}

/** Плитка итога: цветная рамка с подписью сверху и белым окошком со значением. */
function Stat({
  tone,
  icon,
  value,
  label,
  delay,
}: {
  tone: keyof typeof STAT_TONES
  icon: ReactNode
  value: string
  label: string
  delay: number
}) {
  return (
    <motion.div
      className={`rounded-lg border ${STAT_TONES[tone]}`}
      initial={{ opacity: 0, y: 10, scale: 0.9 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ ...spring.bouncy, delay }}
    >
      <span className="block truncate px-1 py-1 text-[11px] font-semibold text-white">{label}</span>
      <span className="flex items-center justify-center gap-1 rounded-[13px] bg-white px-1 py-3.5 text-[17px] font-semibold tabular-nums">
        {icon}
        <span className="whitespace-nowrap">{value}</span>
      </span>
    </motion.div>
  )
}
