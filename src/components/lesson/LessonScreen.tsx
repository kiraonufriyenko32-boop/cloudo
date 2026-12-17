import { L } from '../../lib/i18n'
import { motion } from 'framer-motion'
import { X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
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
  /** Все 4 этапа пройдены; accuracy — доля заданий без ошибок, % */
  onComplete: (knownKeys: string[], accuracy: number) => void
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
  /** Доля текущего этапа — вместе с номером этапа даёт общую полоску урока */
  const [inner, setInner] = useState(0)
  /** Задания (вопросы теста и практики), в которых была хотя бы одна ошибка */
  const wrong = useRef(new Set<string>())
  // Тон берётся из Настроек, но в уроке его можно переключать на лету.
  const [tone, setTone] = useState<Tone>(() => getAppState().settings.tone)

  const subtopic = course.subtopics[index]
  const content = useMemo(() => getSubtopicContent(course, index), [course, index])
  const deck = useMemo<DeckCard[]>(
    () => content.cards.map((c) => ({ key: `${course.id}:${c.id}`, q: c.q, a: c.a })),
    [content, course.id],
  )
  const label = L(`Занятие ${index + 1} из ${course.subtopics.length}`, `Заняття ${index + 1} з ${course.subtopics.length}`)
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
  const go = useCallback((next: Phase) => {
    setInner(0)
    setPhase(next)
  }, [])
  const onCardsDone = useCallback(
    (keys: string[]) => {
      setKnownKeys(keys)
      // Карточки занятия вернутся на повторение через 1, 3 и 7 дней.
      actions.scheduleReviews(deck.map((c) => ({ key: c.key, courseId: course.id, courseTitle: course.title, q: c.q, a: c.a })))
      go(2)
    },
    [go, deck, course.id, course.title],
  )
  const onWrongQuiz = useCallback(
    (q: QuizQuestion) => {
      wrong.current.add(q.id)
      addMistake(`${course.id}:${q.id}`, q.q, `${q.options[q.correct]}. ${q.why}`)
    },
    [addMistake, course.id],
  )
  const practiceStep = useRef(0)
  const onPracticeProgress = useCallback(
    (f: number) => {
      practiceStep.current = Math.round(f * content.practice.length)
      setInner(f)
    },
    [content.practice.length],
  )
  const onWrongPractice = useCallback(() => {
    wrong.current.add(`practice:${practiceStep.current}`)
  }, [])
  const finish = useCallback(() => {
    const graded = content.quiz.length + content.practice.length
    const accuracy = graded === 0 ? 100 : Math.round((100 * Math.max(0, graded - wrong.current.size)) / graded)
    onComplete(knownKeys, accuracy)
  }, [content, knownKeys, onComplete])
  const overall = (phase + Math.min(1, inner)) / 4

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
            <X className="h-5 w-5" strokeWidth={1.75} />
          </RoundButton>
          <div
            className="relative h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-200"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(overall * 100)}
            aria-label={L(`Прогресс урока: этап «${stages()[phase].label}»`, `Прогрес уроку: етап «${stages()[phase].label}»`)}
          >
            <motion.div
              className="h-full min-w-1.5 rounded-full bg-cloud-accent"
              initial={false}
              animate={{ width: `${overall * 100}%` }}
              transition={spring.soft}
            />
          </div>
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
              pictures={course.pictures}
              tone={tone}
              voiceEnabled={settings.voiceEnabled}
              onToneChange={setTone}
              onVoiceToggle={() => actions.setVoiceEnabled(!settings.voiceEnabled)}
              onFinish={() => {
                stopSpeaking()
                go(1)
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
            <Quiz questions={content.quiz} title={title} onWrong={onWrongQuiz} onDone={() => go(3)} onProgress={setInner} />
          </PhaseIn>
        )}
        {phase === 3 && (
          <PhaseIn key="practice">
            <Practice
              tasks={content.practice}
              title={title}
              onDone={finish}
              onWrong={onWrongPractice}
              onProgress={onPracticeProgress}
            />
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
