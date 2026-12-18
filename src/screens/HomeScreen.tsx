import { L } from '../lib/i18n'
import { AnimatePresence, motion } from 'framer-motion'
import { Compass, Plus } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '../components/Button'
import { EmptyState } from '../components/EmptyState'
import { PlanList } from '../components/home/PlanList'
import { LessonResult, type LessonResultData } from '../components/home/LessonResult'
import { HomeRail } from '../components/home/HomeRail'
import { PathHeader } from '../components/home/PathHeader'
import { SphereField } from '../components/home/SphereField'
import { LessonScreen } from '../components/lesson/LessonScreen'
import { Mascot } from '../components/art/Mascot'
import { ensureSubtopic, resumePending } from '../lib/aiQueue'
import { emitHomeReceive } from '../lib/events'
import { describeAiError } from '../lib/ai'
import { showToast } from '../lib/toast'
import { rise, spring } from '../lib/motion'
import { playClick } from '../lib/sound'
import { LESSON_GEMS, PERFECT_BONUS_GEMS } from '../lib/game'
import { actions, selectActiveCourse, selectActiveCourseId, selectCourses, useAppState } from '../lib/store'

interface HomeScreenProps {
  onNewCourse: () => void
}

const XP_NEW = 25
const XP_REPEAT = 10
/** Пауза после «приземления» карточки, прежде чем монетка вжимается */
const PRESS_DELAY_MS = 160
/** Сколько монетка остаётся вжатой-голубой, прежде чем «остыть» и передать свечение */
const PRESS_HOLD_MS = 420

interface CoinRef {
  courseId: string
  index: number
}

interface OpenLesson extends CoinRef {
  startedAt: number
}

export function HomeScreen({ onNewCourse }: HomeScreenProps) {
  const courses = useAppState(selectCourses)
  const activeId = useAppState(selectActiveCourseId)
  const course = useAppState(selectActiveCourse)

  const [lesson, setLesson] = useState<OpenLesson | null>(null)
  const [result, setResult] = useState<LessonResultData | null>(null)
  const [pressing, setPressing] = useState<CoinRef | null>(null)
  /** Монетка, которую нужно вжать после полёта карточки (только если это была текущая подтема) */
  const finishing = useRef<CoinRef | null>(null)
  /** Завершение уже «приземлилось», но ещё не записано в прогресс */
  const pendingComplete = useRef<CoinRef | null>(null)
  const timers = useRef<number[]>([])

  // Если экран уйдёт посреди анимации вжатия — прогресс всё равно сохранится.
  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout)
      const p = pendingComplete.current
      if (p) {
        actions.completeSubtopic(p.courseId, p.index)
        void resumePending()
      }
    },
    [],
  )

  const select = useCallback((id: string) => actions.setActiveCourse(id), [])

  // Монетка (текущая или пройденная) → урок
  const [preparing, setPreparing] = useState<{ title: string; engine: string } | null>(null)

  const openCoin = useCallback(
    (index: number) => {
      if (pressing || preparing || !course) return
      const open = () => setLesson({ courseId: course.id, index, startedAt: Date.now() })
      // Урок ещё дописывается Claude — ждём его (или запускаем) вместо демо-шаблона.
      if (course.generatedBy && !course.subtopics[index].content) {
        setPreparing({ title: course.subtopics[index].title, engine: L('ИИ', 'ШІ') })
        ensureSubtopic(course.id, index)
          .catch((e: unknown) => {
            showToast({
              title: L('Урок пока не готов', 'Урок поки не готовий'),
              text: L(
                `${describeAiError(e)}. Показываю урок в демо-режиме — ИИ попробует ещё раз позже.`,
                `${describeAiError(e)}. Показую урок у демо-режимі — ШІ спробує ще раз пізніше.`,
              ),
            })
          })
          .finally(() => {
            setPreparing(null)
            open()
          })
        return
      }
      open()
    },
    [pressing, preparing, course],
  )

  const closeLesson = useCallback(() => setLesson(null), [])

  const lessonCourse = lesson ? (courses.find((c) => c.id === lesson.courseId) ?? null) : null

  // 1. Все карточки «Знаю!» → статистика + карточка итогов
  const completeLesson = useCallback(
    (knownKeys: string[], accuracy: number) => {
      if (!lesson || !lessonCourse) return
      const isCurrent = !lessonCourse.subtopics[lesson.index]?.done
      const minutes = Math.max(1, Math.round((Date.now() - lesson.startedAt) / 60_000))
      const xp = isCurrent ? XP_NEW : XP_REPEAT
      const gems = LESSON_GEMS + (accuracy === 100 ? PERFECT_BONUS_GEMS : 0)
      actions.recordLesson({ minutes, xp, gems, learnedKeys: knownKeys })
      finishing.current = isCurrent ? { courseId: lesson.courseId, index: lesson.index } : null
      setLesson(null)
      setResult({ subtopicTitle: lessonCourse.subtopics[lesson.index].title, minutes, xp, accuracy, gems, cards: knownKeys.length })
    },
    [lesson, lessonCourse],
  )

  // 2. Карточка долетела до «Главной» → 3. монетка вжимается со щелчком → 4. свечение переезжает дальше
  const onLanded = useCallback(() => {
    setResult(null)
    emitHomeReceive()
    const target = finishing.current
    finishing.current = null
    if (!target) return
    pendingComplete.current = target

    timers.current.push(
      window.setTimeout(() => {
        setPressing(target)
        playClick()
        timers.current.push(
          window.setTimeout(() => {
            pendingComplete.current = null
            actions.completeSubtopic(target.courseId, target.index)
            // Занятие пройдено — Claude заранее готовит следующее по плану.
            void resumePending()
            setPressing(null)
          }, PRESS_HOLD_MS),
        )
      }, PRESS_DELAY_MS),
    )
  }, [])

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start lg:gap-8 xl:gap-10">
      <div className="min-w-0">
        {/* Панель выбора курсов над тропинкой */}
        <motion.div variants={rise}>
          <SphereField courses={courses} activeId={activeId} onSelect={select} onNew={onNewCourse} />
        </motion.div>

        <motion.section variants={rise} className="mt-6" aria-live="polite">
          {course ? (
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={course.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={spring.soft}
              >
                <PathHeader course={course} />
                <PlanList course={course} onOpen={openCoin} />
              </motion.div>
            </AnimatePresence>
          ) : (
            <div className="mx-auto max-w-md">
              <EmptyState
                icon={Compass}
                title={L('Здесь появится твой путь', 'Тут з’явиться твій шлях')}
                description={L(
                  'Создай первый курс — и мы проложим маршрут из коротких лёгких уроков.',
                  'Створи перший курс — і ми прокладемо маршрут із коротких легких уроків.',
                )}
                action={
                  <Button onClick={onNewCourse} className="px-6">
                    <Plus className="h-5 w-5" strokeWidth={2} />
                    {L('Новый курс', 'Новий курс')}
                  </Button>
                }
              />
            </div>
          )}
        </motion.section>
      </div>

      {/* Справа на ПК — статус и «Квесты дня»; на узких экранах — под тропинкой */}
      <div className="mx-auto mt-10 max-w-md lg:sticky lg:top-[88px] lg:mx-0 lg:mt-2 lg:max-w-none">
        <HomeRail />
      </div>

      <AnimatePresence>{preparing && <PreparingLesson title={preparing.title} engine={preparing.engine} />}</AnimatePresence>

      <AnimatePresence>
        {lesson && lessonCourse && (
          <LessonScreen
            key={`${lesson.courseId}-${lesson.index}-${lesson.startedAt}`}
            course={lessonCourse}
            index={lesson.index}
            onClose={closeLesson}
            onComplete={completeLesson}
          />
        )}
      </AnimatePresence>
      <LessonResult result={result} onLanded={onLanded} />
      <AnimatePresence>
      </AnimatePresence>
    </div>
  )
}

/** Экран ожидания, пока Claude дописывает урок, на который нажали. */
function PreparingLesson({ title, engine }: { title: string; engine: string }) {
  return (
    <motion.div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-white/95 px-6 text-center backdrop-blur-xs"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <Mascot mood="think" size={120} />
      <h2 className="mt-5 text-[24px] font-semibold tracking-tight text-ink">{L('Готовим урок…', 'Готуємо урок…')}</h2>
      <p className="mt-1 text-[16px] font-medium text-cloud-deep">{title}</p>
      <p className="mt-3 max-w-[34ch] text-[14px] text-ink-muted">
        {L(
          `${engine} дописывает объяснения и задания — обычно это 10–30 секунд.`,
          `${engine} дописує пояснення й завдання — зазвичай це 10–30 секунд.`,
        )}
      </p>
    </motion.div>
  )
}
