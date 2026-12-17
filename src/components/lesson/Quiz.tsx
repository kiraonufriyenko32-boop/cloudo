import { L } from '../../lib/i18n'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Check, X as XIcon } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { seededShuffle } from '../../lib/content/text'
import type { QuizQuestion } from '../../lib/content/types'
import { spring } from '../../lib/motion'
import { playKnow, playRetry } from '../../lib/sound'
import { Button } from '../Button'
import { MascotSays } from '../art/Mascot'

interface QuizProps {
  questions: QuizQuestion[]
  title: string
  /** Ошибочный ответ → «Разбор ошибок» */
  onWrong: (q: QuizQuestion) => void
  onDone: (correctCount: number) => void
  /** Доля пройденного этапа (0…1) — для общей полоски урока */
  onProgress?: (fraction: number) => void
  /** Вернёт true, если идти дальше нельзя (закончились жизни) */
  onBlocked?: () => boolean
}

const LETTERS = ['А', 'Б', 'В', 'Г']

/** Этап 3: мини-тест с мгновенным фидбеком — почему верно или в чём ловушка. */
export function Quiz({ questions, title, onWrong, onDone, onProgress, onBlocked }: QuizProps) {
  const [index, setIndex] = useState(0)
  const [picked, setPicked] = useState<number | null>(null)
  const [correctCount, setCorrectCount] = useState(0)
  const q = questions[index]
  const isLast = index === questions.length - 1

  // Варианты перемешиваются (стабильно для вопроса), правильный не всегда первый.
  const order = useMemo(() => seededShuffle([0, 1, 2, 3], q.id), [q.id])
  const answered = picked !== null
  const isRight = answered && picked === q.correct
  const fraction = (index + (answered ? 1 : 0)) / questions.length
  useEffect(() => onProgress?.(fraction), [fraction, onProgress])

  const pick = (optionIndex: number) => {
    if (answered) return
    setPicked(optionIndex)
    if (optionIndex === q.correct) {
      playKnow()
      setCorrectCount((c) => c + 1)
    } else {
      playRetry()
      onWrong(q)
    }
  }

  const next = () => {
    if (!answered || onBlocked?.()) return
    if (isLast) {
      onDone(correctCount)
      return
    }
    setPicked(null)
    setIndex((i) => i + 1)
  }

  // Клавиши 1–4 / А–Г выбирают вариант, Enter — дальше.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return
      const n = ['1', '2', '3', '4'].indexOf(e.key)
      if (n !== -1 && !answered) pick(order[n])
      if (e.key === 'Enter' && answered) next()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div className="flex h-full flex-col">
      <p className="shrink-0 truncate px-4 pt-1 text-center text-[13px] font-semibold text-ink-faint">
        {L(`Вопрос ${index + 1} из ${questions.length}`, `Запитання ${index + 1} з ${questions.length}`)} · {title}
      </p>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 md:px-8">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={q.id}
            initial={{ opacity: 0, x: 30 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -30 }}
            transition={spring.soft}
            className="mx-auto max-w-2xl"
          >
            <div className="mb-4">
              <MascotSays
                mood={!answered ? 'think' : isRight ? 'happy' : 'sad'}
                text={!answered ? thinkLine(index) : isRight ? praiseLine(index) : cheerLine(index)}
              />
            </div>
            <h2 className="text-[22px] font-semibold leading-snug tracking-tight text-ink [text-wrap:balance] md:text-[28px]">
              {q.q}
            </h2>

            <div className="mt-6 grid gap-3" role="radiogroup" aria-label={L('Варианты ответа', 'Варіанти відповіді')}>
              {order.map((optIndex, pos) => {
                const isCorrect = optIndex === q.correct
                const isPicked = optIndex === picked
                const state = !answered ? 'idle' : isCorrect ? 'correct' : isPicked ? 'wrong' : 'dim'
                return (
                  <motion.button
                    key={optIndex}
                    type="button"
                    role="radio"
                    aria-checked={isPicked}
                    disabled={answered}
                    onClick={() => pick(optIndex)}
                    animate={state === 'wrong' ? { x: [0, -6, 6, -3, 3, 0] } : { x: 0 }}
                    transition={{ duration: 0.35 }}
                    /* Объёмная кнопка: толстая нижняя граница, при нажатии «проседает» */
                    className={`flex min-h-[60px] w-full items-center gap-3 rounded-lg border px-4 py-3 text-left text-[16px] font-medium transition-[background-color,border-color,transform] duration-150 md:text-[17px] ${
                      state === 'idle'
                        ? 'border-line bg-white text-ink hover:bg-slate-50 '
                        : state === 'correct'
                          ? 'border-emerald-400 bg-emerald-50 text-emerald-600'
                          : state === 'wrong'
                            ? 'border-rose-400 bg-rose-50 text-rose-600'
                            : 'border-line bg-white text-ink-faint'
                    }`}
                  >
                    <span
                      className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl text-[14px] font-semibold ${
                        state === 'correct'
                          ? 'bg-emerald-400 text-white'
                          : state === 'wrong'
                            ? 'bg-rose-400 text-white'
                            : 'border border-line bg-white text-ink-faint'
                      }`}
                    >
                      {state === 'correct' ? (
                        <Check className="h-4 w-4" strokeWidth={3.5} />
                      ) : state === 'wrong' ? (
                        <XIcon className="h-4 w-4" strokeWidth={3.5} />
                      ) : (
                        LETTERS[pos]
                      )}
                    </span>
                    <span className="flex-1">{q.options[optIndex]}</span>
                  </motion.button>
                )
              })}
            </div>

          </motion.div>
        </AnimatePresence>
      </div>

      {/* Нижняя панель: после ответа окрашивается в зелёный или красный и показывает разбор */}
      <div
        className={`shrink-0 border-t px-4 pt-4 transition-colors duration-200 md:px-8 ${
          !answered ? 'border-line bg-white' : isRight ? 'border-emerald-50 bg-emerald-50' : 'border-rose-50 bg-rose-50'
        }`}
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 16px)' }}
      >
        <div className="mx-auto flex max-w-4xl flex-col gap-4 sm:flex-row sm:items-center sm:gap-8">
          <div className="min-w-0 flex-1" aria-live="polite">
            {answered && (
              <motion.div
                key={q.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={spring.bouncy}
                className="flex items-start gap-4"
              >
                <span
                  className={`hidden h-16 w-16 shrink-0 place-items-center rounded-full bg-white sm:grid ${
                    isRight ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {isRight ? <Check className="h-9 w-9" strokeWidth={1.75} /> : <XIcon className="h-9 w-9" strokeWidth={1.75} />}
                </span>
                <div className={`max-h-[34vh] min-w-0 overflow-y-auto ${isRight ? 'text-emerald-700' : 'text-rose-600'}`}>
                  <p className="text-[20px] font-semibold leading-tight">
                    {isRight ? L('Верно! Почему так:', 'Правильно! Чому так:') : L('Ловушка!', 'Пастка!')}
                  </p>
                  {!isRight && <p className="mt-1 text-[15px] font-semibold leading-relaxed">{q.trap}</p>}
                  <p className="mt-1 text-[15px] font-semibold leading-relaxed">
                    {!isRight && (
                      <span className="font-semibold">
                        {L('Правильно', 'Правильна відповідь')}: {q.options[q.correct]}.{' '}
                      </span>
                    )}
                    {q.why}
                  </p>
                  {!isRight && (
                    <p className="mt-1.5 text-[13px] font-medium opacity-75">
                      {L('Вопрос добавлен в «Разбор ошибок».', 'Запитання додано в «Розбір помилок».')}
                    </p>
                  )}
                </div>
              </motion.div>
            )}
          </div>
          <Button
            onClick={next}
            disabled={!answered}
            variant={!answered ? 'primary' : isRight ? 'success' : 'danger'}
            className="w-full shrink-0 sm:w-auto sm:px-10"
          >
            {isLast ? L('К практике', 'До практики') : L('Следующий вопрос', 'Наступне запитання')}
            <ArrowRight className="h-5 w-5" strokeWidth={1.75} />
          </Button>
        </div>
      </div>
    </div>
  )
}

// Реплики Облачка: стабильные для каждого вопроса, чтобы не мелькали при перерисовке.
const pickLine = (lines: [string, string][], n: number) => {
  const [ru, uk] = lines[n % lines.length]
  return L(ru, uk)
}
const thinkLine = (n: number) =>
  pickLine(
    [
      ['Выбери один вариант.', 'Обери один варіант.'],
      ['Вспомни схему из объяснения.', 'Згадай схему з пояснення.'],
      ['Прочитай варианты до конца.', 'Прочитай варіанти до кінця.'],
    ],
    n,
  )
const praiseLine = (n: number) =>
  pickLine(
    [
      ['Верно.', 'Правильно.'],
      ['Точный ответ.', 'Точна відповідь.'],
    ],
    n,
  )
const cheerLine = (n: number) =>
  pickLine(
    [
      ['Неверно — разбор ниже.', 'Неправильно — розбір нижче.'],
      ['Это ловушка. Посмотри пояснение.', 'Це пастка. Переглянь пояснення.'],
    ],
    n,
  )
