import { L } from '../lib/i18n'
import { AnimatePresence, motion } from 'framer-motion'
import { CircleCheck, Dumbbell } from 'lucide-react'
import { Mascot } from '../components/art/Mascot'
import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '../components/Button'
import { EmptyState } from '../components/EmptyState'
import { ScreenTitle } from '../components/ScreenTitle'
import { Flashcards, type DeckCard } from '../components/lesson/Flashcards'
import { rise, spring } from '../lib/motion'
import { playSuccess } from '../lib/sound'
import { actions, selectMistakes, useAppState, type Mistake } from '../lib/store'

export function MistakesScreen() {
  const mistakes = useAppState(selectMistakes)
  const [training, setTraining] = useState<Mistake[] | null>(null)

  return (
    <>
      <ScreenTitle eyebrow={L('Повторение', 'Повторення')} title={L('Разбор ошибок', 'Розбір помилок')} />

      {mistakes.length === 0 ? (
        <EmptyState
          icon={CircleCheck}
          title={L('Ошибок нет', 'Помилок немає')}
          description={L(
            'Карточки, на которых нажмёшь «Повторить», появятся здесь.',
            'Картки, на яких натиснеш «Повторити», з’являться тут.',
          )}
        />
      ) : (
        <>
          <motion.div variants={rise} className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[15px] font-medium text-ink-muted">
              {mistakes.length}{' '}
              {plural(
                mistakes.length,
                L('сложная карточка', 'складна картка'),
                L('сложные карточки', 'складні картки'),
                L('сложных карточек', 'складних карток'),
              )}
            </p>
            <Button onClick={() => setTraining([...mistakes])} className="w-full sm:w-auto">
              <Dumbbell className="h-5 w-5" strokeWidth={1.75} />
              {L('Отработать ошибки', 'Відпрацювати помилки')}
            </Button>
          </motion.div>

          <motion.ul variants={rise} className="mt-5 space-y-3">
            <AnimatePresence initial={false}>
              {mistakes.map((m) => (
                <motion.li
                  key={m.key}
                  layout
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: 40, transition: { duration: 0.2 } }}
                  transition={spring.soft}
                  className="rounded-xl border border-line bg-white p-4"
                >
                  <p className="truncate text-[13px] font-semibold text-rose-500">
                    {m.subtopicTitle} <span className="font-semibold text-ink-faint">· {m.courseTitle}</span>
                  </p>
                  <p className="mt-1 text-base font-semibold leading-snug text-ink">{m.q}</p>
                </motion.li>
              ))}
            </AnimatePresence>
          </motion.ul>
        </>
      )}

      <AnimatePresence>
        {training && (
          <Trainer
            key="trainer"
            deck={training.map((m) => ({ key: m.key, q: m.q, a: m.a, caption: `${m.subtopicTitle} · ${m.courseTitle}` }))}
            label={L('Отработка ошибок', 'Відпрацювання помилок')}
            doneTitle={L('Ошибки отработаны', 'Помилки відпрацьовано')}
            doneText={L('Все карточки из этой тренировки отмечены как выученные.', 'Усі картки з цього тренування позначено як вивчені.')}
            onKnow={(card) => actions.resolveMistake(card.key)}
            onClose={() => setTraining(null)}
          />
        )}
      </AnimatePresence>
    </>
  )
}

interface TrainerProps {
  deck: DeckCard[]
  label: string
  doneTitle: string
  doneText: string
  onKnow: (card: DeckCard) => void
  onRetry?: (card: DeckCard) => void
  onClose: () => void
}

/** Тренировка колоды на весь экран: «Знаю!» засчитывает карточку, «Повторить» возвращает её в конец колоды. */
export function Trainer({ deck: source, label, doneTitle, doneText, onKnow, onRetry: onRetryCard, onClose }: TrainerProps) {
  // Колода фиксируется при открытии: ответы меняют хранилище, но не состав тренировки.
  const [deck] = useState(source)
  const [done, setDone] = useState(false)

  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  const onRetry = useCallback((card: DeckCard) => onRetryCard?.(card), [onRetryCard])
  const onDone = useCallback(() => {
    playSuccess()
    setDone(true)
  }, [])

  return createPortal(
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={label}
      className="fixed inset-0 z-50 bg-white"
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 24 }}
      transition={spring.soft}
    >
      {done ? (
        <div className="flex h-full flex-col items-center justify-center px-6 text-center">
          <Mascot mood="happy" size={120} />
          <h2 className="mt-5 text-[28px] font-semibold tracking-tight text-ink">
            {doneTitle}
          </h2>
          <p className="mt-2 max-w-[32ch] text-[15px] text-ink-muted">
            {doneText}
          </p>
          <Button className="mt-8 w-full max-w-xs" onClick={onClose}>
            {L('Готово', 'Готово')}
          </Button>
        </div>
      ) : (
        <Flashcards
          repair
          cards={deck}
          title={label}
          onClose={onClose}
          onRetry={onRetry}
          onKnow={onKnow}
          onDone={onDone}
        />
      )}
    </motion.div>,
    document.body,
  )
}

function plural(n: number, one: string, few: string, many: string) {
  const m10 = n % 10
  const m100 = n % 100
  if (m10 === 1 && m100 !== 11) return one
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few
  return many
}
