import { L } from '../../lib/i18n'
import { AnimatePresence, motion } from 'framer-motion'
import { Trophy } from 'lucide-react'
import { Fragment, useEffect, useRef, type CSSProperties } from 'react'
import { PathIllustration, themeOf } from '../art/PathArt'
import { Chest } from './Chest'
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

/** После какой подтемы стоит «Сундук награды» (середина маршрута); null — маршрут слишком короткий. */
export const chestAfter = (count: number): number | null => (count >= 3 ? Math.ceil(count / 2) - 1 : null)

/**
 * Где на изгибах рисовать иллюстрации: точки, где тропинка дальше всего уходит в сторону,
 * не подряд — чтобы картинки не толпились. Возвращает «номер иллюстрации» для слота.
 */
function artSlots(total: number): Map<number, number> {
  const out = new Map<number, number>()
  let last = -3
  for (let k = 0; k <= total; k++) {
    if (Math.abs(offset(k)) >= 0.6 && k - last >= 2) {
      out.set(k, out.size)
      last = k
    }
  }
  return out
}

/** Иллюстрация на свободной стороне изгиба: напротив монетки, относительно центра тропинки. */
function ArtAt({ slot, n, theme }: { slot: number; n: number; theme: ReturnType<typeof themeOf> }) {
  const o = offset(slot)
  const side = o > 0 ? -1 : 1
  return (
    <div
      className="pointer-events-none absolute bottom-[-10px] left-1/2 h-[var(--art)] w-[var(--art)]"
      style={
        {
          transform: `translateX(calc(-50% - var(--amp) * ${o.toFixed(3)} + ${side} * var(--art-d)))`,
        } as CSSProperties
      }
    >
      <PathIllustration theme={theme} n={n} />
    </div>
  )
}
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
    activeRef.current?.scrollIntoView({
      block: 'center',
      behavior: reduce ? 'auto' : 'smooth',
    })
  }, [progress])

  const stateOf = (i: number): CoinState => {
    if (i < progress) return 'done'
    if (i === pressingIndex) return 'pressing'
    return i === progress ? 'active' : 'future'
  }

  const chestAt = chestAfter(subtopics.length)
  // Слоты тропинки: монетки + сундук; по слоту считается изгиб змейки.
  const slotOf = (i: number) => (chestAt !== null && i > chestAt ? i + 1 : i)
  const finalSlot = subtopics.length + (chestAt !== null ? 1 : 0)
  const arts = artSlots(finalSlot)
  const theme = themeOf(course.title)

  return (
    <ol
      className="flex flex-col items-center gap-7 pb-4 pt-2 [--amp:52px] [--art-d:100px] [--art:72px] sm:[--amp:72px] sm:[--art-d:150px] sm:[--art:100px] md:[--amp:80px]"
      aria-label={L('Маршрут подтем', 'Маршрут підтем')}
    >
      {subtopics.map((s, i) => {
        const state = stateOf(i)
        const isActive = state === 'active'
        const holdsCallout = isActive || state === 'pressing'
        const slot = slotOf(i)
        return (
          <Fragment key={s.id}>
            <li
              ref={isActive ? activeRef : undefined}
              className={`relative flex justify-center transition-[padding] duration-500 ${holdsCallout ? 'pt-[140px]' : ''}`}
              style={
                {
                  transform: `translateX(calc(var(--amp) * ${offset(slot).toFixed(3)}))`,
                } as CSSProperties
              }
            >
              {arts.has(slot) && <ArtAt slot={slot} n={arts.get(slot)!} theme={theme} />}
              <AnimatePresence>
                {isActive && (
                  <ActiveCallout key="callout" index={i} title={s.title} shift={-offset(slot) * 0.7} onOpen={() => onOpen(i)} />
                )}
              </AnimatePresence>
              <Coin index={i} title={s.title} state={state} onOpen={onOpen} />
            </li>
            {i === chestAt && (
              <li
                className="relative flex justify-center"
                style={
                  {
                    transform: `translateX(calc(var(--amp) * ${offset(slot + 1).toFixed(3)}))`,
                  } as CSSProperties
                }
              >
                {arts.has(slot + 1) && <ArtAt slot={slot + 1} n={arts.get(slot + 1)!} theme={theme} />}
                <Chest course={course} unlocked={progress > chestAt} />
              </li>
            )}
          </Fragment>
        )
      })}

      <li
        className="relative flex flex-col items-center gap-2 pt-2"
        style={{
          transform: `translateX(calc(var(--amp) * ${offset(finalSlot).toFixed(3)}))`,
        }}
      >
        {arts.has(finalSlot) && <ArtAt slot={finalSlot} n={arts.get(finalSlot)!} theme={theme} />}
        {/* Финальный кубок: золотой и объёмный, когда маршрут пройден */}
        <motion.span
          initial={false}
          animate={{
            scale: finished ? 1.08 : 1,
            rotate: finished ? [0, -6, 6, 0] : 0,
          }}
          transition={spring.bouncy}
          className={`grid h-[84px] w-[84px] place-items-center rounded-full border-b-[6px] ${
            finished
              ? 'border-amber-600 bg-amber-400 text-white shadow-[0_10px_24px_-8px_rgba(217,119,6,0.7)]'
              : 'border-slate-300 bg-slate-100 text-slate-300'
          }`}
        >
          <Trophy className="h-10 w-10" strokeWidth={2.4} fill={finished ? '#FDE68A' : 'none'} />
        </motion.span>
        <span className={`text-[13px] font-extrabold ${finished ? 'text-amber-600' : 'text-ink-faint'}`}>
          {finished ? L('Маршрут пройден!', 'Маршрут пройдено!') : L('Финальный кубок', 'Фінальний кубок')}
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
            <span className="block text-[12px] font-extrabold text-cloud-accent">
              {L('Подтема', 'Підтема')} {index + 1}
            </span>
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
