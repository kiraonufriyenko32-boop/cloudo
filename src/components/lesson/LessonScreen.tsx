import { L } from '../../lib/i18n'
import { motion } from 'framer-motion'
import { Check, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { getSubtopicContent } from '../../lib/content'
import type { QuizQuestion, Tone } from '../../lib/content/types'
import type { Course } from '../../lib/courses'
import { spring } from '../../lib/motion'
import { stopSpeaking } from '../../lib/speech'
import { actions, getAppState, selectSettings, useAppState } from '../../lib/store'
import { Board } from './Board'
import { Flashcards, type DeckCard } from './Flashcards'
import { RoundButton } from './LessonControls'
import { Practice } from './Practice'
import { Quiz } from './Quiz'

interface LessonScreenProps {
  course: Course
  index: number
  /** Выход посреди урока: прогресс не меняется */
  onClose: () => void
  /** Все 4 этапа пройдены */
  onComplete: (knownKeys: string[]) => void
}

type Phase = 0 | 1 | 2 | 3

const stages = () => [
  { label: L('Доска', 'Дошка'), short: L('Доска', 'Дошка') },
  { label: L('Карточки', 'Картки'), short: L('Карты', 'Картки') },
  { label: L('Мини-тест', 'Міні-тест'), short: L('Тест', 'Тест') },
  { label: L('Практика', 'Практика'), short: L('Практика', 'Практика') },
]

/** Урок подтемы в 4 этапа: доска → карточки → мини-тест → практика «Собери мысль». */
export function LessonScreen({ course, index, onClose, onComplete }: LessonScreenProps) {
  const settings = useAppState(selectSettings)
  const [phase, setPhase] = useState<Phase>(0)
  const [knownKeys, setKnownKeys] = useState<string[]>([])
  // Тон берётся из Настроек, но в уроке его можно переключать на лету.
  const [tone, setTone] = useState<Tone>(() => getAppState().settings.tone)

  const subtopic = course.subtopics[index]
  const content = useMemo(() => getSubtopicContent(course, index), [course, index])
  const deck = useMemo<DeckCard[]>(
    () => content.cards.map((c) => ({ key: `${course.id}:${c.id}`, q: c.q, a: c.a })),
    [content, course.id],
  )
  const label = L(`Подтема ${index + 1} из ${course.subtopics.length}`, `Підтема ${index + 1} з ${course.subtopics.length}`)
  const title = `${label} · ${subtopic.title}`

  const close = useCallback(() => {
    stopSpeaking()
    onClose()
  }, [onClose])

  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [close])

  const addMistake = useCallback(
    (key: string, q: string, a: string) =>
      actions.addMistake({ key, courseId: course.id, courseTitle: course.title, subtopicTitle: subtopic.title, q, a }),
    [course.id, course.title, subtopic.title],
  )

  const onRetryCard = useCallback((card: DeckCard) => addMistake(card.key, card.q, card.a), [addMistake])
  const onKnowCard = useCallback(() => undefined, [])
  const onCardsDone = useCallback((keys: string[]) => {
    setKnownKeys(keys)
    setPhase(2)
  }, [])
  const onWrongQuiz = useCallback(
    (q: QuizQuestion) => addMistake(`${course.id}:${q.id}`, q.q, `${q.options[q.correct]}. ${q.why}`),
    [addMistake, course.id],
  )

  return createPortal(
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={L(`Урок: ${subtopic.title}`, `Урок: ${subtopic.title}`)}
      className="fixed inset-0 z-50 flex flex-col bg-white"
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 24 }}
      transition={spring.soft}
    >
      {/* Общая шапка урока: выход и индикатор 4 этапов */}
      <div className="shrink-0 px-4 md:px-8" style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}>
        <div className="mx-auto flex max-w-6xl items-center gap-3 pb-2 md:pt-2">
          <RoundButton label={L('Выйти из урока', 'Вийти з уроку')} onClick={close}>
            <X className="h-5 w-5" strokeWidth={2.6} />
          </RoundButton>
          <StageBar phase={phase} />
        </div>
      </div>

      <div className="min-h-0 flex-1">
        {phase === 0 && (
          <motion.div key="board" className="h-full">
            <Board
              courseTitle={course.title}
              subtopicTitle={subtopic.title}
              subtopicLabel={label}
              content={content}
              demoMode={!course.generatedBy || !course.subtopics[index].content}
              tone={tone}
              voiceEnabled={settings.voiceEnabled}
              onToneChange={setTone}
              onVoiceToggle={() => actions.setVoiceEnabled(!settings.voiceEnabled)}
              onFinish={() => {
                stopSpeaking()
                setPhase(1)
              }}
            />
          </motion.div>
        )}
        {phase === 1 && (
          <PhaseIn key="cards">
            <Flashcards cards={deck} title={title} onRetry={onRetryCard} onKnow={onKnowCard} onDone={onCardsDone} />
          </PhaseIn>
        )}
        {phase === 2 && (
          <PhaseIn key="quiz">
            <Quiz questions={content.quiz} title={title} onWrong={onWrongQuiz} onDone={() => setPhase(3)} />
          </PhaseIn>
        )}
        {phase === 3 && (
          <PhaseIn key="practice">
            <Practice tasks={content.practice} title={title} onDone={() => onComplete(knownKeys)} />
          </PhaseIn>
        )}
      </div>
    </motion.div>,
    document.body,
  )
}

/** Каждый новый этап мягко въезжает справа. */
function PhaseIn({ children }: { children: ReactNode }) {
  return (
    <motion.div className="h-full" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} transition={spring.soft}>
      {children}
    </motion.div>
  )
}

/** Индикатор этапов: 1. Доска → 2. Карточки → 3. Мини-тест → 4. Практика. */
function StageBar({ phase }: { phase: Phase }) {
  return (
    <ol className="flex min-w-0 flex-1 items-center gap-1 sm:gap-2" aria-label={L('Этапы урока', 'Етапи уроку')}>
      {stages().map((s, i) => {
        const done = i < phase
        const active = i === phase
        return (
          <li
            key={s.label}
            // На телефоне неактивные этапы — компактные кружки, активный получает место под название.
            className={`flex min-w-0 items-center gap-1 sm:gap-2 ${active ? 'flex-1' : 'w-10 flex-none md:w-auto md:flex-1'}`}
            aria-current={active ? 'step' : undefined}
          >
            <span
              className={`relative flex h-10 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-2xl px-1.5 text-[12px] font-extrabold transition-colors duration-300 sm:px-3 sm:text-[14px] ${
                active
                  ? 'text-white'
                  : done
                    ? 'bg-cloud-mist text-cloud-deep'
                    : 'bg-white text-ink-faint ring-1 ring-inset ring-cloud-soft'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="stage-pill"
                  className="absolute inset-0 rounded-2xl bg-cloud-accent shadow-button"
                  transition={spring.bouncy}
                />
              )}
              <span
                className={`relative grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] ${
                  active ? 'bg-white/25' : done ? 'bg-cloud-accent text-white' : 'bg-cloud-mist'
                }`}
              >
                {done ? <Check className="h-3 w-3" strokeWidth={3.5} /> : i + 1}
              </span>
              <span className={`relative truncate ${active ? '' : 'hidden md:inline'}`}>
                <span className="lg:hidden">{s.short}</span>
                <span className="hidden lg:inline">{s.label}</span>
              </span>
            </span>
          </li>
        )
      })}
    </ol>
  )
}
