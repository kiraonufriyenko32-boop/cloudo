import { L } from '../../lib/i18n'
import { AnimatePresence, motion } from 'framer-motion'
import { Trophy } from 'lucide-react'
import { useEffect, useRef, type CSSProperties } from 'react'
import type { Course } from '../../lib/courses'
import { spring } from '../../lib/motion'
import { Coin, type CoinState } from './Coin'

interface CoinPathProps {
  course: Course
  /** Индекс монетки, которая прямо сейчас вжимается (между итогами урока и сменой прогресса) */
  pressingIndex: number | null
  onOpen: (index: number) => void
}

/** Плавная S-змейка: смещение по синусу. Амплитуда задаётся CSS-переменной --amp (меняется по брейкпоинтам). */
const offset = (i: number) => Math.sin(i * 0.95)

export function CoinPath({ course, pressingIndex, onOpen }: CoinPathProps) {
  const { subtopics, progress } = course
  const finished = progress >= subtopics.length
  const activeRef = useRef<HTMLLIElement>(null)
  const prevProgress = useRef(progress)

  // Когда монетка вжалась и свечение перешло дальше — мягко подкручиваем экран к новой активной.
  useEffect(() => {
    if (prevProgress.current === progress) return
    prevProgress.current = progress
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    activeRef.current?.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' })
  }, [progress])

  const stateOf = (i: number): CoinState => {
    if (i < progress) return 'done'
    if (i === pressingIndex) return 'pressing'
    return i === progress ? 'active' : 'future'
  }

  return (
    <ol
      className="flex flex-col items-center gap-7 pb-4 pt-2 [--amp:52px] sm:[--amp:72px] md:[--amp:80px]"
      aria-label={L('Маршрут подтем', 'Маршрут підтем')}
    >
      {subtopics.map((s, i) => {
        const state = stateOf(i)
        const isActive = state === 'active'
        const holdsCallout = isActive || state === 'pressing'
        return (
          <li
            key={s.id}
            ref={isActive ? activeRef : undefined}
            className={`relative flex justify-center transition-[padding] duration-500 ${holdsCallout ? 'pt-[140px]' : ''}`}
            style={{ transform: `translateX(calc(var(--amp) * ${offset(i).toFixed(3)}))` } as CSSProperties}
          >
            <AnimatePresence>
              {isActive && (
                <ActiveCallout
                  key="callout"
                  index={i}
                  title={s.title}
                  shift={-offset(i) * 0.7}
                  onOpen={() => onOpen(i)}
                />
              )}
            </AnimatePresence>
            <Coin index={i} title={s.title} state={state} onOpen={onOpen} />
          </li>
        )
      })}

      <li
        className="flex flex-col items-center gap-2 pt-2"
        style={{ transform: `translateX(calc(var(--amp) * ${offset(subtopics.length).toFixed(3)}))` }}
      >
        <motion.span
          initial={false}
          animate={{ scale: finished ? 1.1 : 1 }}
          transition={spring.bouncy}
          className={`grid h-[72px] w-[72px] place-items-center rounded-full ${
            finished
              ? 'bg-cloud-accent text-white shadow-button'
              : 'border-2 border-dashed border-cloud-soft bg-white text-cloud-soft'
          }`}
        >
          <Trophy className="h-8 w-8" strokeWidth={2.2} />
        </motion.span>
        <span className={`text-[13px] font-extrabold ${finished ? 'text-cloud-deep' : 'text-ink-faint'}`}>
          {finished ? L('Маршрут пройден!', 'Маршрут пройдено!') : L('Финиш', 'Фініш')}
        </span>
      </li>
    </ol>
  )
}

interface ActiveCalloutProps {
  index: number
  title: string
  /** Сдвиг к центру тропинки в долях --amp, чтобы плашка не упиралась в край экрана */
  shift: number
  onOpen: () => void
}

function ActiveCallout({ index, title, shift, onOpen }: ActiveCalloutProps) {
  const amp = shift.toFixed(3)
  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-1 z-10 flex justify-center"
      style={{ transform: `translateX(calc(var(--amp) * ${amp}))` }}
    >
      <motion.div
        className="pointer-events-auto w-[min(240px,70vw)] shrink-0"
        initial={{ opacity: 0, y: 10, scale: 0.9 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 6, scale: 0.9 }}
        transition={spring.bouncy}
      >
        <div className="anim-bob">
          <button
            type="button"
            onClick={onOpen}
            className="relative block w-full rounded-2xl border border-cloud-soft bg-white px-4 py-3 text-center shadow-float"
          >
            <span className="block text-[12px] font-extrabold text-cloud-accent">{L('Подтема', 'Підтема')} {index + 1}</span>
            <span className="mt-0.5 block truncate text-[15px] font-extrabold text-ink">{title}</span>
            <span className="mt-2 inline-flex min-h-[32px] items-center rounded-full bg-cloud-accent px-4 text-[13px] font-extrabold text-white">
              {L('Начать', 'Почати')}
            </span>
            {/* Хвостик указывает ровно на центр монетки, даже когда плашка сдвинута к центру */}
            <span
              className="absolute -bottom-[7px] h-3.5 w-3.5 rotate-45 border-b border-r border-cloud-soft bg-white"
              style={{ left: `calc(50% - 7px - var(--amp) * ${amp})` }}
              aria-hidden
            />
          </button>
        </div>
      </motion.div>
    </div>
  )
}
