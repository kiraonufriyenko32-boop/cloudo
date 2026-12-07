import { L } from '../../lib/i18n'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Check, Lightbulb, TriangleAlert, X as XIcon } from 'lucide-react'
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
}

const LETTERS = ['А', 'Б', 'В', 'Г']

/** Этап 3: мини-тест с мгновенным фидбеком — почему верно или в чём ловушка. */
export function Quiz({ questions, title, onWrong, onDone }: QuizProps) {
  const [index, setIndex] = useState(0)
  const [picked, setPicked] = useState<number | null>(null)
  const [correctCount, setCorrectCount] = useState(0)
  const q = questions[index]
  const isLast = index === questions.length - 1

  // Варианты перемешиваются (стабильно для вопроса), правильный не всегда первый.
  const order = useMemo(() => seededShuffle([0, 1, 2, 3], q.id), [q.id])
  const answered = picked !== null
  const isRight = answered && picked === q.correct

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
    if (!answered) return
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
      <div className="shrink-0 px-4 pt-2 md:px-8">
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          <div
            className="flex flex-1 items-center gap-1.5"
            aria-label={L(`Вопрос ${index + 1} из ${questions.length}`, `Запитання ${index + 1} з ${questions.length}`)}
          >
            {questions.map((_, i) => (
              <div key={i} className="h-2 flex-1 overflow-hidden rounded-full bg-cloud-soft">
                <motion.div
                  className="h-full rounded-full bg-cloud-accent"
                  initial={false}
                  animate={{ width: i < index || (i === index && answered) ? '100%' : '0%' }}
                  transition={spring.soft}
                />
              </div>
            ))}
          </div>
          <span className="text-[15px] font-extrabold tabular-nums text-ink-muted">
            {index + 1}/{questions.length}
          </span>
        </div>
        <p className="mt-3 truncate text-center text-[13px] font-extrabold text-cloud-accent">{title}</p>
      </div>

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
            <h2 className="text-[22px] font-extrabold leading-snug tracking-tight text-ink [text-wrap:balance] md:text-[28px]">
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
                    className={`flex min-h-[60px] w-full items-center gap-3 rounded-2xl border-2 border-b-[5px] px-4 py-3 text-left text-[16px] font-bold transition-[background-color,border-color,transform] duration-150 md:text-[17px] ${
                      state === 'idle'
                        ? 'border-slate-200 border-b-slate-300 bg-white text-ink hover:border-sky-300 hover:border-b-sky-400 hover:bg-sky-50 active:translate-y-[3px] active:border-b-2'
                        : state === 'correct'
                          ? 'border-emerald-300 border-b-emerald-500 bg-emerald-50 text-emerald-800'
                          : state === 'wrong'
                            ? 'border-rose-300 border-b-rose-500 bg-rose-50 text-rose-700'
                            : 'border-slate-200 border-b-slate-200 bg-white text-ink-faint'
                    }`}
                  >
                    <span
                      className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl text-[14px] font-extrabold ${
                        state === 'correct'
                          ? 'bg-emerald-400 text-white'
                          : state === 'wrong'
                            ? 'bg-rose-400 text-white'
                            : 'bg-cloud-mist text-cloud-deep'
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

            <AnimatePresence>
              {answered && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={spring.soft}
                  className={`mt-5 rounded-2xl p-4 ${isRight ? 'bg-emerald-50' : 'bg-amber-50'}`}
                  aria-live="polite"
                >
                  <p
                    className={`flex items-center gap-2 text-[15px] font-extrabold ${isRight ? 'text-emerald-700' : 'text-amber-700'}`}
                  >
                    {isRight ? (
                      <Lightbulb className="h-5 w-5" strokeWidth={2.4} />
                    ) : (
                      <TriangleAlert className="h-5 w-5" strokeWidth={2.4} />
                    )}
                    {isRight ? L('Верно! Почему так:', 'Правильно! Чому так:') : L('Ловушка!', 'Пастка!')}
                  </p>
                  {!isRight && <p className="mt-1.5 text-[15px] leading-relaxed text-ink">{q.trap}</p>}
                  <p className="mt-1.5 text-[15px] leading-relaxed text-ink">
                    {!isRight && (
                      <span className="font-extrabold">
                        {L('Правильно', 'Правильна відповідь')}: {q.options[q.correct]}.{' '}
                      </span>
                    )}
                    {q.why}
                  </p>
                  {!isRight && (
                    <p className="mt-2 text-[13px] font-semibold text-ink-faint">
                      {L('Вопрос добавлен в «Разбор ошибок».', 'Запитання додано в «Розбір помилок».')}
                    </p>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </AnimatePresence>
      </div>

      <div
        className="shrink-0 border-t border-cloud-mist bg-white px-4 pt-3 md:px-8"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 14px)' }}
      >
        <div className="mx-auto flex max-w-2xl justify-end">
          <Button onClick={next} disabled={!answered} className="w-full sm:w-auto sm:px-10">
            {isLast ? L('К практике', 'До практики') : L('Следующий вопрос', 'Наступне запитання')}
            <ArrowRight className="h-5 w-5" strokeWidth={2.8} />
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
      ['Читай внимательно — ловушки рядом!', 'Читай уважно — пастки поруч!'],
      ['Хм, а ты как думаешь?', 'Хм, а ти як думаєш?'],
      ['Не спеши, вспомни схему с доски.', 'Не поспішай, згадай схему з дошки.'],
    ],
    n,
  )
const praiseLine = (n: number) =>
  pickLine(
    [
      ['Ура, точно в цель!', 'Ура, точно в ціль!'],
      ['Вот это да! Так держать!', 'Оце так! Так тримати!'],
      ['Идеально! Ты всё поняла.', 'Ідеально! Ти все зрозуміла.'],
    ],
    n,
  )
const cheerLine = (n: number) =>
  pickLine(
    [
      ['Ничего страшного — разберём ошибку!', 'Нічого страшного — розберемо помилку!'],
      ['Ой, хитрая ловушка. Теперь ты её знаешь!', 'Ой, хитра пастка. Тепер ти її знаєш!'],
      ['Ошибки — это рост. Читай пояснение!', 'Помилки — це ріст. Читай пояснення!'],
    ],
    n,
  )
