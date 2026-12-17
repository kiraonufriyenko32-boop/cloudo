import { motion } from 'framer-motion'
import { CalendarClock } from 'lucide-react'
import { AnimatePresence } from 'framer-motion'
import { useMemo, useRef, useState } from 'react'
import { Button } from '../components/Button'
import { EmptyState } from '../components/EmptyState'
import { ScreenTitle } from '../components/ScreenTitle'
import type { DeckCard } from '../components/lesson/Flashcards'
import { daysFromToday, formatShort } from '../lib/dates'
import { L } from '../lib/i18n'
import { rise } from '../lib/motion'
import { REVIEW_INTERVALS } from '../lib/review'
import { actions, selectReviews, useAppState } from '../lib/store'
import { Trainer } from './MistakesScreen'

/** Умное повторение: карточки пройденных занятий возвращаются через 1, 3 и 7 дней. */
export function ReviewScreen() {
  const reviews = useAppState(selectReviews)
  const [deck, setDeck] = useState<DeckCard[] | null>(null)
  // «Наперёд» — тренировка карточек, чей день ещё не настал: расписание при этом не меняется.
  const [ahead, setAhead] = useState(false)
  // Карточка, на которой нажали «Повторить», в этой тренировке уже не засчитывается как «знаю».
  const forgotten = useRef(new Set<string>())

  const due = useMemo(() => reviews.filter((r) => daysFromToday(r.due) <= 0), [reviews])
  const later = useMemo(() => {
    const byDay = new Map<string, number>()
    reviews
      .filter((r) => daysFromToday(r.due) > 0)
      .forEach((r) => byDay.set(r.due, (byDay.get(r.due) ?? 0) + 1))
    return [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b))
  }, [reviews])

  const start = (early = false) => {
    forgotten.current = new Set()
    setAhead(early)
    const list = early ? reviews.filter((r) => daysFromToday(r.due) > 0) : due
    setDeck(list.map((r) => ({ key: r.key, q: r.q, a: r.a, caption: r.courseTitle })))
  }

  return (
    <>
      <ScreenTitle eyebrow={L('Через 1, 3 и 7 дней', 'Через 1, 3 і 7 днів')} title={L('Повторение', 'Повторення')} />

      {reviews.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title={L('Пока нечего повторять', 'Поки нічого повторювати')}
          description={L(
            'После занятия его карточки появятся здесь: завтра, затем через 3 дня и через неделю — пока не запомнятся.',
            'Після заняття його картки з’являться тут: завтра, потім через 3 дні і через тиждень — доки не запам’ятаються.',
          )}
        />
      ) : (
        <>
          <motion.div variants={rise} className="rounded-lg border border-line bg-white p-5">
            <p className="text-[13px] font-medium text-ink-muted">{L('На сегодня', 'На сьогодні')}</p>
            <p className="mt-1 text-[28px] font-semibold tabular-nums tracking-tight text-ink">
              {due.length}{' '}
              <span className="text-[15px] font-medium text-ink-muted">{L('карточек', 'карток')}</span>
            </p>
            {due.length > 0 ? (
              <Button className="mt-4 w-full sm:w-auto" onClick={() => start()}>
                {L('Повторить', 'Повторити')}
              </Button>
            ) : (
              <>
                <p className="mt-2 text-[14px] text-ink-muted">
                  {L('Сегодня всё повторено. Следующие карточки — по расписанию ниже.', 'Сьогодні все повторено. Наступні картки — за розкладом нижче.')}
                </p>
                <Button variant="soft" className="mt-4 w-full sm:w-auto" onClick={() => start(true)}>
                  {L('Повторить наперёд', 'Повторити наперед')}
                </Button>
              </>
            )}
          </motion.div>

          {later.length > 0 && (
            <motion.section variants={rise} className="mt-6" aria-labelledby="later-title">
              <h2 id="later-title" className="mb-2 text-[15px] font-semibold text-ink">
                {L('Дальше', 'Далі')}
              </h2>
              <ul className="divide-y divide-line rounded-lg border border-line bg-white">
                {later.map(([day, count]) => (
                  <li key={day} className="flex items-center justify-between gap-3 px-4 py-3 text-[14px]">
                    <span className="text-ink">{daysFromToday(day) === 1 ? L('Завтра', 'Завтра') : formatShort(day)}</span>
                    <span className="tabular-nums text-ink-muted">
                      {count} {L('карт.', 'карт.')}
                    </span>
                  </li>
                ))}
              </ul>
            </motion.section>
          )}

          <motion.p variants={rise} className="mt-6 text-[13px] leading-relaxed text-ink-faint">
            {L(
              `Карточка, которую ты помнишь, возвращается всё реже: через ${REVIEW_INTERVALS.join(', ')} дней. Забытая — снова завтра.`,
              `Картка, яку ти пам’ятаєш, повертається дедалі рідше: через ${REVIEW_INTERVALS.join(', ')} днів. Забута — знову завтра.`,
            )}
          </motion.p>
        </>
      )}

      <AnimatePresence>
        {deck && (
          <Trainer
            key="review"
            deck={deck}
            label={ahead ? L('Повторение наперёд', 'Повторення наперед') : L('Повторение', 'Повторення')}
            doneTitle={L('Повторение закончено', 'Повторення завершено')}
            doneText={
              ahead
                ? L('Расписание не изменилось: карточки вернутся в свой день.', 'Розклад не змінився: картки повернуться у свій день.')
                : L('Эти карточки вернутся позже по расписанию.', 'Ці картки повернуться пізніше за розкладом.')
            }
            onRetry={(card) => {
              if (ahead || forgotten.current.has(card.key)) return
              forgotten.current.add(card.key)
              actions.answerReview(card.key, false)
            }}
            onKnow={(card) => {
              if (!ahead && !forgotten.current.has(card.key)) actions.answerReview(card.key, true)
            }}
            onClose={() => setDeck(null)}
          />
        )}
      </AnimatePresence>
    </>
  )
}
