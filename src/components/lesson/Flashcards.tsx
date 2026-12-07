import { L } from '../../lib/i18n'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, RotateCcw, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { spring } from '../../lib/motion'
import { playFlip, playKnow, playRetry } from '../../lib/sound'
import { RoundButton } from './LessonControls'

export interface DeckCard {
  /** Уникальный ключ карточки (courseId:cardId) */
  key: string
  q: string
  a: string
  /** Подпись над вопросом, например название подтемы */
  caption?: string
}

interface FlashcardsProps {
  cards: DeckCard[]
  /** Заголовок в шапке */
  title: string
  /** Кнопка выхода в шапке (в уроке выход — в общей шапке этапов) */
  onClose?: () => void
  onRetry: (card: DeckCard) => void
  onKnow: (card: DeckCard) => void
  /** Все карточки отвечены на «Знаю!» */
  onDone: (knownKeys: string[]) => void
  /** Режим «Робота над помилками»: оранжевая плашка вместо заголовка */
  repair?: boolean
}

interface Turn {
  key: string
  /** Уникален для каждого показа (карточка может вернуться в колоду) */
  showId: number
}

/**
 * Колода 3D-флеш-карт. Переворот по оси Y (клик / пробел).
 * «Повторить» — карточка уходит в конец колоды; «Знаю!» — засчитывается.
 * Колода заканчивается, когда все карточки отвечены на «Знаю!».
 */
export function Flashcards({ cards, title, onClose, onRetry, onKnow, onDone, repair = false }: FlashcardsProps) {
  const byKey = useMemo(() => new Map(cards.map((c) => [c.key, c])), [cards])
  const showCounter = useRef(cards.length)
  const [queue, setQueue] = useState<Turn[]>(() => cards.map((c, i) => ({ key: c.key, showId: i })))
  const [known, setKnown] = useState<string[]>([])
  const [retried, setRetried] = useState<Set<string>>(() => new Set())
  const [flipped, setFlipped] = useState(false)
  const [exitKind, setExitKind] = useState<'know' | 'retry'>('know')
  const doneRef = useRef(false)

  const current = queue[0]
  const card = current ? byKey.get(current.key) : undefined
  const total = cards.length

  const flip = useCallback(() => {
    if (!card) return
    playFlip()
    setFlipped((f) => !f)
  }, [card])

  const answer = useCallback(
    (kind: 'know' | 'retry') => {
      if (!card || !current || !flipped) return
      setExitKind(kind)
      setFlipped(false)
      if (kind === 'retry') {
        playRetry()
        onRetry(card)
        setRetried((r) => new Set(r).add(card.key))
        setQueue((q) => [...q.slice(1), { key: card.key, showId: showCounter.current++ }])
      } else {
        playKnow()
        onKnow(card)
        setKnown((k) => (k.includes(card.key) ? k : [...k, card.key]))
        setQueue((q) => q.slice(1))
      }
    },
    [card, current, flipped, onKnow, onRetry],
  )

  // Колода пуста → все карточки выучены.
  useEffect(() => {
    if (queue.length > 0 || doneRef.current) return
    doneRef.current = true
    const t = window.setTimeout(() => onDone(known), 380)
    return () => clearTimeout(t)
  }, [queue.length, known, onDone])

  // Клавиатура: пробел/Enter — перевернуть; 1 или ← — «Повторить»; 2 или → — «Знаю!».
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      const onControl = !!el && (el.tagName === 'BUTTON' || el.tagName === 'INPUT')
      if ((e.code === 'Space' || e.key === 'Enter') && !onControl) {
        e.preventDefault()
        flip()
      } else if (flipped && (e.key === '1' || e.key === 'ArrowLeft')) {
        answer('retry')
      } else if (flipped && (e.key === '2' || e.key === 'ArrowRight')) {
        answer('know')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [flip, answer, flipped])

  const remainingBehind = Math.min(2, Math.max(0, queue.length - 1))

  return (
    <div className="flex h-full flex-col">
      {/* Шапка: выход и прогресс по карточкам */}
      <div
        className="shrink-0 px-4 md:px-8"
        style={onClose ? { paddingTop: 'max(12px, env(safe-area-inset-top))' } : { paddingTop: 8 }}
      >
        <div className="mx-auto flex max-w-2xl items-center gap-3 md:pt-2">
          {onClose && (
            <RoundButton label={L('Выйти', 'Вийти')} onClick={onClose}>
              <X className="h-5 w-5" strokeWidth={2.6} />
            </RoundButton>
          )}
          <div
            className="h-2.5 flex-1 overflow-hidden rounded-full bg-cloud-soft"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={known.length}
            aria-label={L('Выучено карточек', 'Вивчено карток')}
          >
            <motion.div
              className="h-full rounded-full bg-cloud-accent"
              initial={false}
              animate={{ width: `${(known.length / total) * 100}%` }}
              transition={spring.soft}
            />
          </div>
          <span className="w-14 text-right text-[15px] font-extrabold tabular-nums text-ink-muted">
            {known.length}/{total}
          </span>
        </div>
        {repair ? (
          <p className="mt-3 flex justify-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border-b-[3px] border-orange-600 bg-orange-500 px-3.5 py-1 text-[13px] font-extrabold uppercase tracking-wide text-white">
              <RotateCcw className="h-4 w-4" strokeWidth={2.8} />
              {L('Работа над ошибками', 'Робота над помилками')}
            </span>
          </p>
        ) : (
          <p className="mt-3 truncate text-center text-[13px] font-extrabold text-cloud-accent">{title}</p>
        )}
      </div>

      {/* Колода */}
      <div className="flex min-h-0 flex-1 items-center justify-center px-5 py-4">
        <div className="relative w-full max-w-xl" style={{ height: 'min(52vh, 400px)' }}>
          {/* Карточки в стопке позади */}
          {Array.from({ length: remainingBehind }).map((_, i) => (
            <div
              key={`behind-${i}`}
              className="absolute inset-0 rounded-[28px] border-2 border-cloud-soft bg-white"
              style={{
                transform: `translateY(${(i + 1) * 10}px) scale(${1 - (i + 1) * 0.04})`,
                zIndex: -i - 1,
                opacity: 1 - (i + 1) * 0.25,
              }}
              aria-hidden
            />
          ))}

          <AnimatePresence initial={false} custom={exitKind}>
            {card && current && (
              <motion.div
                key={current.showId}
                className="absolute inset-0"
                custom={exitKind}
                initial={{ opacity: 0, y: 24, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={exitKind === 'know' ? { opacity: 0, x: 90, y: -10, scale: 0.94 } : { opacity: 0, y: 40, scale: 0.9 }}
                transition={spring.soft}
                style={{ perspective: 1400 }}
              >
                <motion.button
                  type="button"
                  onClick={flip}
                  aria-label={
                    flipped
                      ? L(
                          `Ответ: ${card.a}. Нажми, чтобы снова увидеть вопрос`,
                          `Відповідь: ${card.a}. Натисни, щоб знову побачити запитання`,
                        )
                      : L(
                          `Вопрос: ${card.q}. Нажми, чтобы увидеть ответ`,
                          `Запитання: ${card.q}. Натисни, щоб побачити відповідь`,
                        )
                  }
                  className="flip-card relative block h-full w-full text-left"
                  initial={false}
                  animate={{ rotateY: flipped ? 180 : 0 }}
                  transition={{ type: 'spring', stiffness: 180, damping: 22 }}
                  whileTap={{ scale: 0.985 }}
                >
                  {/* Лицевая сторона — вопрос */}
                  <span className="flip-face flex flex-col rounded-[28px] border-2 border-cloud-soft bg-white p-6 shadow-float md:p-10">
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-extrabold text-cloud-accent">{L('Вопрос', 'Запитання')}</span>
                      {retried.has(card.key) && (
                        <span className="rounded-full bg-rose-50 px-2.5 py-1 text-[12px] font-extrabold text-rose-500">
                          {L('сложная', 'складна')}
                        </span>
                      )}
                    </span>
                    {card.caption && (
                      <span className="mt-1 truncate text-[13px] font-semibold text-ink-faint">{card.caption}</span>
                    )}
                    <span className="flex flex-1 items-center justify-center text-center text-[22px] font-extrabold leading-snug text-ink [text-wrap:balance] md:text-[28px]">
                      {card.q}
                    </span>
                    <span className="text-center text-[13px] font-semibold text-ink-faint">
                      {L('Нажми или пробел — перевернуть', 'Натисни або пробіл — перевернути')}
                    </span>
                  </span>

                  {/* Обратная сторона — ответ */}
                  <span className="flip-face flip-back flex flex-col rounded-[28px] border-2 border-cloud-accent/40 bg-cloud-mist p-6 shadow-float md:p-10">
                    <span className="text-[13px] font-extrabold text-cloud-deep">{L('Ответ', 'Відповідь')}</span>
                    <span className="flex flex-1 items-center justify-center overflow-y-auto text-center text-[19px] font-bold leading-relaxed text-ink [text-wrap:balance] md:text-[23px]">
                      {card.a}
                    </span>
                  </span>
                </motion.button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Ответ ученика — появляется после переворота */}
      <div className="shrink-0 px-5 pt-2" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 18px)' }}>
        <div className="mx-auto flex h-[60px] max-w-xl items-center gap-3">
          <AnimatePresence>
            {flipped && card && (
              <>
                <motion.button
                  key="retry"
                  type="button"
                  onClick={() => answer('retry')}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10, transition: { duration: 0.12 } }}
                  whileTap={{ scale: 0.95 }}
                  transition={spring.bouncy}
                  className="flex h-[56px] flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-rose-200 bg-white text-base font-extrabold text-rose-500 hover:bg-rose-50"
                >
                  <RotateCcw className="h-5 w-5" strokeWidth={2.6} />
                  {L('Повторить', 'Повторити')}
                </motion.button>
                <motion.button
                  key="know"
                  type="button"
                  onClick={() => answer('know')}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10, transition: { duration: 0.12 } }}
                  whileTap={{ scale: 0.95 }}
                  transition={{ ...spring.bouncy, delay: 0.05 }}
                  className="flex h-[56px] flex-1 items-center justify-center gap-2 rounded-2xl bg-cloud-accent text-base font-extrabold text-white shadow-button hover:bg-[#2FB3EE]"
                >
                  <Check className="h-5 w-5" strokeWidth={3} />
                  {L('Знаю!', 'Знаю!')}
                </motion.button>
              </>
            )}
          </AnimatePresence>
          {!flipped && card && (
            <p className="w-full text-center text-[14px] font-semibold text-ink-faint">
              {L('Сначала вспомни ответ, потом переверни', 'Спершу згадай відповідь, потім переверни')}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
