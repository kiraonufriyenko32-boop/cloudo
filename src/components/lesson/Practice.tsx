import { L } from '../../lib/i18n'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Check, RotateCcw, Sparkles } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { seededShuffle } from '../../lib/content/text'
import type { ClozeTask } from '../../lib/content/types'
import { spring } from '../../lib/motion'
import { playKnow, playPop, playRetry } from '../../lib/sound'
import { Button } from '../Button'
import { MascotSays } from '../art/Mascot'

interface PracticeProps {
  tasks: ClozeTask[]
  title: string
  onDone: () => void
}

type Segment = { kind: 'text'; value: string } | { kind: 'blank'; answer: string; index: number }

interface Chip {
  id: number
  word: string
}

function parse(text: string): Segment[] {
  const out: Segment[] = []
  let last = 0
  let n = 0
  for (const m of text.matchAll(/\[\[([^\]]+)\]\]/g)) {
    if (m.index! > last) out.push({ kind: 'text', value: text.slice(last, m.index) })
    out.push({ kind: 'blank', answer: m[1].trim(), index: n++ })
    last = m.index! + m[0].length
  }
  if (last < text.length) out.push({ kind: 'text', value: text.slice(last) })
  return out
}

/** Этап 4: «Собери мысль» — правило с пропусками, слова вставляются тапом из плашек снизу. */
export function Practice({ tasks, title, onDone }: PracticeProps) {
  const [index, setIndex] = useState(0)
  const task = tasks[index]
  const isLast = index === tasks.length - 1

  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 px-4 pt-2 md:px-8">
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          <div
            className="flex flex-1 items-center gap-1.5"
            aria-label={L(`Задание ${index + 1} из ${tasks.length}`, `Завдання ${index + 1} з ${tasks.length}`)}
          >
            {tasks.map((_, i) => (
              <div key={i} className="h-2 flex-1 overflow-hidden rounded-full bg-cloud-soft">
                <motion.div
                  className="h-full rounded-full bg-cloud-accent"
                  initial={false}
                  animate={{ width: i < index ? '100%' : '0%' }}
                  transition={spring.soft}
                />
              </div>
            ))}
          </div>
          <span className="text-[15px] font-extrabold tabular-nums text-ink-muted">
            {index + 1}/{tasks.length}
          </span>
        </div>
        <p className="mt-3 truncate text-center text-[13px] font-extrabold text-cloud-accent">{title}</p>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={task.id}
          className="flex min-h-0 flex-1 flex-col"
          initial={{ opacity: 0, x: 30 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -30 }}
          transition={spring.soft}
        >
          <ClozeBoard
            task={task}
            isLast={isLast}
            onSolved={() => {
              if (isLast) onDone()
              else setIndex((i) => i + 1)
            }}
          />
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

function ClozeBoard({ task, isLast, onSolved }: { task: ClozeTask; isLast: boolean; onSolved: () => void }) {
  const segments = useMemo(() => parse(task.text), [task.text])
  const answers = useMemo(() => segments.flatMap((s) => (s.kind === 'blank' ? [s.answer] : [])), [segments])
  const chips = useMemo<Chip[]>(
    () => seededShuffle([...answers, ...task.distractors], task.id).map((word, id) => ({ id, word })),
    [answers, task.distractors, task.id],
  )
  const [filled, setFilled] = useState<(number | null)[]>(() => answers.map(() => null))
  const [active, setActive] = useState(0)
  const [result, setResult] = useState<boolean[] | null>(null)
  const [attempts, setAttempts] = useState(0)
  const clearTimer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(clearTimer.current), [])

  const used = new Set(filled.filter((x): x is number => x !== null))
  const allFilled = filled.every((x) => x !== null)
  const solved = result?.every(Boolean) ?? false

  const place = (chip: Chip) => {
    if (solved || used.has(chip.id)) return
    playPop()
    setResult(null)
    const target = filled[active] === null ? active : filled.findIndex((x) => x === null)
    if (target === -1) return
    const next = [...filled]
    next[target] = chip.id
    const nextEmpty = next.findIndex((x) => x === null)
    setFilled(next)
    setActive(nextEmpty === -1 ? target : nextEmpty)
  }

  const clearBlank = (i: number) => {
    if (solved) return
    setResult(null)
    setActive(i)
    if (filled[i] === null) return
    playPop()
    setFilled((f) => f.map((x, k) => (k === i ? null : x)))
  }

  const check = () => {
    const res = filled.map((chipId, i) => chips.find((c) => c.id === chipId)?.word.toLowerCase() === answers[i].toLowerCase())
    setResult(res)
    setAttempts((a) => a + 1)
    if (res.every(Boolean)) {
      playKnow()
      return
    }
    playRetry()
    // Неверные слова через мгновение возвращаются в плашки — можно попробовать снова.
    clearTimer.current = window.setTimeout(() => {
      setFilled((f) => f.map((x, i) => (res[i] ? x : null)))
      setActive(res.findIndex((ok) => !ok))
    }, 900)
  }

  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 md:px-8">
        <div className="mx-auto max-w-2xl">
          <div className="mb-4">
            <MascotSays
              mood={solved ? 'happy' : result ? 'sad' : 'idle'}
              text={
                solved
                  ? attempts === 1
                    ? L('С первого раза! Ты супер!', 'З першого разу! Ти супер!')
                    : L('Получилось! Мысль собрана.', 'Вийшло! Думку зібрано.')
                  : result
                    ? L('Почти! Поменяй подсвеченные слова.', 'Майже! Заміни підсвічені слова.')
                    : L('Собери правило из слов внизу — я в тебя верю!', 'Збери правило зі слів унизу — я в тебе вірю!')
              }
            />
          </div>
          <p className="mb-3 flex items-center gap-2 text-[15px] font-extrabold text-ink-muted">
            <Sparkles className="h-4 w-4 text-cloud-accent" strokeWidth={2.4} />
            {L('Собери мысль: вставь слова в пропуски', 'Збери думку: встав слова в пропуски')}
          </p>

          <div className="rounded-3xl border-2 border-cloud-soft bg-white p-5 text-[20px] font-bold leading-[2.3] text-ink md:p-7 md:text-[23px]">
            {segments.map((seg, i) => {
              if (seg.kind === 'text') return <span key={i}>{seg.value}</span>
              const chipId = filled[seg.index]
              const word = chips.find((c) => c.id === chipId)?.word
              const state = result
                ? result[seg.index]
                  ? 'ok'
                  : 'bad'
                : chipId !== null
                  ? 'filled'
                  : seg.index === active
                    ? 'active'
                    : 'empty'
              return (
                <motion.button
                  key={i}
                  type="button"
                  onClick={() => clearBlank(seg.index)}
                  aria-label={
                    word
                      ? L(
                          `Пропуск ${seg.index + 1}: ${word}. Нажми, чтобы убрать`,
                          `Пропуск ${seg.index + 1}: ${word}. Натисни, щоб прибрати`,
                        )
                      : L(`Пропуск ${seg.index + 1}: пусто`, `Пропуск ${seg.index + 1}: порожньо`)
                  }
                  animate={state === 'bad' ? { x: [0, -5, 5, -3, 3, 0] } : { x: 0 }}
                  transition={{ duration: 0.35 }}
                  className={`mx-1 inline-flex min-h-[44px] min-w-[96px] items-center justify-center rounded-xl border-2 px-3 align-middle text-[18px] leading-none transition-colors md:text-[20px] ${
                    state === 'ok'
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                      : state === 'bad'
                        ? 'border-rose-300 bg-rose-50 text-rose-600'
                        : state === 'filled'
                          ? 'border-cloud-accent bg-cloud-mist text-cloud-deep'
                          : state === 'active'
                            ? 'border-dashed border-cloud-accent bg-white text-transparent'
                            : 'border-dashed border-cloud-soft bg-white text-transparent'
                  }`}
                >
                  {word ?? '·'}
                </motion.button>
              )
            })}
          </div>

          <div className="mt-6 flex flex-wrap justify-center gap-2.5" aria-label={L('Слова для вставки', 'Слова для вставлення')}>
            {chips.map((chip) => {
              const isUsed = used.has(chip.id)
              return (
                <motion.button
                  key={chip.id}
                  type="button"
                  onClick={() => place(chip)}
                  disabled={isUsed || solved}
                  layout
                  whileTap={{ scale: 0.92 }}
                  transition={spring.snappy}
                  className={`min-h-[50px] rounded-2xl border-2 px-4 text-[17px] font-extrabold transition-[opacity,transform,border-color] duration-150 ${
                    isUsed
                      ? 'border-dashed border-cloud-soft bg-transparent text-transparent'
                      : 'border-slate-200 border-b-[5px] border-b-slate-300 bg-white text-ink hover:border-sky-300 hover:border-b-sky-400 active:translate-y-[3px] active:border-b-2'
                  }`}
                >
                  {chip.word}
                </motion.button>
              )
            })}
          </div>

          <div className="mt-5 min-h-[28px] text-center" aria-live="polite">
            {result && !solved && (
              <p className="text-[15px] font-bold text-rose-500">
                {L(
                  'Почти! Подсвеченные слова вернулись в плашки — попробуй ещё раз.',
                  'Майже! Підсвічені слова повернулися в плашки — спробуй ще раз.',
                )}
              </p>
            )}
            {solved && (
              <motion.p
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="inline-flex items-center gap-2 text-[16px] font-extrabold text-emerald-600"
              >
                <Check className="h-5 w-5" strokeWidth={3} />
                {attempts === 1
                  ? L('Идеально с первого раза!', 'Ідеально з першого разу!')
                  : L('Готово — мысль собрана!', 'Готово — думку зібрано!')}
              </motion.p>
            )}
          </div>
        </div>
      </div>

      <div
        className="shrink-0 border-t border-cloud-mist bg-white px-4 pt-3 md:px-8"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 14px)' }}
      >
        <div className="mx-auto flex max-w-2xl justify-end gap-3">
          {!solved && filled.some((x) => x !== null) && (
            <Button
              variant="soft"
              onClick={() => {
                setFilled(answers.map(() => null))
                setResult(null)
                setActive(0)
              }}
              className="px-4"
              aria-label={L('Очистить пропуски', 'Очистити пропуски')}
            >
              <RotateCcw className="h-5 w-5" strokeWidth={2.6} />
            </Button>
          )}
          {solved ? (
            <Button onClick={onSolved} className="w-full sm:w-auto sm:px-10">
              {isLast ? L('Завершить подтему', 'Завершити підтему') : L('Следующее задание', 'Наступне завдання')}
              <ArrowRight className="h-5 w-5" strokeWidth={2.8} />
            </Button>
          ) : (
            <Button onClick={check} disabled={!allFilled} className="w-full sm:w-auto sm:px-10">
              {L('Проверить', 'Перевірити')}
            </Button>
          )}
        </div>
      </div>
    </>
  )
}
