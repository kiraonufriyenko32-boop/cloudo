import { L } from '../../lib/i18n'
import { AnimatePresence, motion, type Variants } from 'framer-motion'
import { ArrowLeft, ArrowRight, Sparkles, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { canReadMaterial, engineNow, type Engine } from '../../lib/ai'
import { resumePending } from '../../lib/aiQueue'
import { buildCourse, buildDemoCourse, draftPictures, type BuildStage, type CourseBuildResult, type CourseDraft } from '../../lib/courseFactory'
import { savePictures } from '../../lib/pictureStore'
import { GRADE_MAX, type CheckType, type Course, type PrepHours } from '../../lib/courses'
import { daysFromToday, type DateKey } from '../../lib/dates'
import { spring } from '../../lib/motion'
import { actions } from '../../lib/store'
import { showToast } from '../../lib/toast'
import { Button } from '../Button'
import { Generating } from './Generating'
import { StepCheckType } from './StepCheckType'
import { StepDate } from './StepDate'
import { StepGrade } from './StepGrade'
import { StepMaterials } from './StepMaterials'
import { StepSubject } from './StepSubject'
import { MAX_TOTAL_BYTES, needsAI, type MaterialItem } from '../../lib/materials/types'

const STEP_COUNT = 5

interface Draft {
  title: string
  /** Необязательный конспект пользователя */
  notes: string
  grade: number
  checkType: CheckType | null
  date: DateKey | null
  hours: PrepHours | null
  /** Файлы и ссылки с последнего шага */
  materials: MaterialItem[]
}

const INITIAL: Draft = { title: '', notes: '', grade: 10, checkType: null, date: null, hours: null, materials: [] }

const slide: Variants = {
  enter: (dir: number) => ({ x: dir > 0 ? '60%' : '-60%', opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (dir: number) => ({ x: dir > 0 ? '-60%' : '60%', opacity: 0 }),
}

function isStepValid(step: number, d: Draft): boolean {
  switch (step) {
    case 0:
      return d.title.trim().length >= 2
    case 1:
      return d.grade >= 1 && d.grade <= GRADE_MAX
    case 2:
      return d.checkType !== null
    case 3:
      return d.date !== null && (daysFromToday(d.date) !== 1 || d.hours !== null)
    case 4:
      return (
        !d.materials.some((m) => m.status === 'reading') &&
        d.materials.reduce((n, m) => n + (m.file?.size ?? 0), 0) <= MAX_TOTAL_BYTES
      )
    default:
      return false
  }
}

interface WizardProps {
  onClose: () => void
  onCreated: (course: Course) => void
}

export function Wizard({ onClose, onCreated }: WizardProps) {
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState(1)
  const [draft, setDraft] = useState<Draft>(INITIAL)
  const [generating, setGenerating] = useState(false)
  /** Запущенная сборка курса (Claude или демо) */
  const [task, setTask] = useState<Promise<CourseBuildResult> | null>(null)
  const [usesAI, setUsesAI] = useState<Engine | null>(null)
  const [readsMaterials, setReadsMaterials] = useState(false)
  const [stage, setStage] = useState<BuildStage | undefined>()
  const dialogRef = useRef<HTMLDivElement>(null)

  const update = useCallback(<K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }))
  }, [])

  const valid = isStepValid(step, draft)
  const isLast = step === STEP_COUNT - 1

  const goNext = () => {
    if (!valid) return
    if (isLast) {
      if (!draft.date || !draft.checkType || generating) return
      startBuild()
      return
    }
    setDir(1)
    setStep((s) => s + 1)
  }

  // finish — useCallback: берём материалы из ref, чтобы видеть их актуальными, а не со старого рендера.
  const materialsRef = useRef(draft.materials)
  materialsRef.current = draft.materials

  const courseDraft = (): CourseDraft => ({
    title: draft.title.trim().replace(/\s+/g, ' '),
    targetGrade: draft.grade,
    checkType: draft.checkType!,
    examDate: draft.date!,
    prepHours: daysFromToday(draft.date!) === 1 ? draft.hours : null,
    notes: draft.notes.trim() || undefined,
    materials: draft.materials.filter((m) => m.status === 'ready'),
  })

  /** Запустить сборку курса (и при «Спробувати ще раз»). */
  const startBuild = () => {
    const engine = engineNow()
    setUsesAI(engine)
    setReadsMaterials(draft.materials.some((m) => needsAI(m) && canReadMaterial(m, engine)))
    setStage(undefined)
    setTask(buildCourse(courseDraft(), setStage))
    setGenerating(true)
  }

  const goBack = () => {
    if (step === 0) return
    setDir(-1)
    setStep((s) => s - 1)
  }

  const finish = useCallback(
    async (result: CourseBuildResult) => {
      // Картинки из презентаций — в IndexedDB; что не сохранилось, курс не упоминает.
      const drafts = draftPictures({ materials: materialsRef.current } as CourseDraft)
      if (drafts.length && result.course.pictures) {
        const saved = new Set(await savePictures(drafts))
        const pictures = result.course.pictures.filter((p) => saved.has(p.id))
        result = { ...result, course: { ...result.course, pictures: pictures.length ? pictures : undefined } }
      }
      actions.addCourse(result.course)
      // Остальные уроки Claude дописывает в фоне, пока ученик проходит первые.
      void resumePending()
      onCreated(result.course)
      const n = result.skipped ?? 0
      const skippedNote = n
        ? result.mode === 'demo'
          ? L(
              ` Фото и сканы (${n}) в демо-режиме не читаются — вставь их текст в поле конспекта.`,
              ` Фото й скани (${n}) у демо-режимі не читаються — встав їхній текст у поле конспекту.`,
            )
          : L(
              ` Не получилось прочитать ${n} ${plural(n, 'файл', 'файла', 'файлов')} — вставь их текст в поле конспекта.`,
              ` Не вдалося прочитати ${n} ${plural(n, 'файл', 'файли', 'файлів')} — встав їхній текст у поле конспекту.`,
            )
        : ''
      const source = result.course.materials?.length
        ? L('твоим материалам', 'твоїми матеріалами')
        : L('твоему конспекту', 'твоїм конспектом')
      if (result.mode === 'ai') {
        showToast({
          tone: 'success',
          title: L('Маршрут собран', 'Маршрут зібрано'),
          text:
            (result.course.fromNotes
              ? L(
                  `План по дням, объяснения, тест и карточки — строго по ${source}.`,
                  `План по днях, пояснення, тест і картки — суворо за ${source}.`,
                )
              : L('План по дням, объяснения и карточки — под твою тему и цель.', 'План по днях, пояснення і картки — під твою тему і мету.')) +
            skippedNote,
        })
      } else {
        const how = result.course.fromNotes
          ? L(
              `Курс собран по ${source} без ИИ: занятия и задания — из их текста.`,
              `Курс зібрано за ${source} без ШІ: заняття й завдання — з їхнього тексту.`,
            )
          : result.notesTooShort
            ? L(
                'Текста в материалах маловато, поэтому курс собран по умному шаблону.',
                'Тексту в матеріалах замало, тому курс зібрано за розумним шаблоном.',
              )
            : L('Курс собран по умному шаблону.', 'Курс зібрано за розумним шаблоном.')
        showToast({
          title: L('Демо-режим', 'Демо-режим'),
          text: `${how}${skippedNote || ''}`,
        })
      }
    },
    [onCreated],
  )

  // Блокируем прокрутку страницы под визардом и ставим фокус внутрь.
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialogRef.current?.focus()
    return () => {
      document.body.style.overflow = prev
    }
  }, [])

  // Esc закрывает, Tab не выходит за пределы окна.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape' && !generating) {
      e.stopPropagation()
      onClose()
      return
    }
    if (e.key !== 'Tab' || !dialogRef.current) return
    const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )
    if (focusables.length === 0) return
    const first = focusables[0]
    const last = focusables[focusables.length - 1]
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }

  const progress = generating ? 1 : (step + 1) / STEP_COUNT

  return (
    <div className="fixed inset-0 z-50 flex sm:items-center sm:justify-center sm:p-6">
      <motion.div
        className="absolute inset-0 bg-sky-950/25"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        onClick={generating ? undefined : onClose}
      />

      <motion.div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={L('Новый курс', 'Новий курс')}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        className="relative flex h-full w-full flex-col overflow-hidden bg-white outline-hidden sm:h-[min(800px,94dvh)] sm:max-w-lg sm:rounded-xl sm:shadow-float"
        initial={{ y: 40, opacity: 0, scale: 0.98 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: 40, opacity: 0, scale: 0.98 }}
        transition={spring.soft}
      >
        {/* Верхняя панель */}
        <div className="shrink-0 px-5 pb-1" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
          <div className="flex h-16 items-center justify-between gap-3">
            <IconButton label={L('Назад', 'Назад')} onClick={goBack} hidden={step === 0 || generating}>
              <ArrowLeft className="h-5 w-5" strokeWidth={1.75} />
            </IconButton>

            <AnimatePresence mode="wait" initial={false}>
              <motion.p
                key={generating ? 'gen' : step}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.15 }}
                className="text-[15px] font-semibold text-ink-muted"
              >
                {generating
                  ? L('Почти готово', 'Майже готово')
                  : L(`Шаг ${step + 1} из ${STEP_COUNT}`, `Крок ${step + 1} з ${STEP_COUNT}`)}
              </motion.p>
            </AnimatePresence>

            <IconButton label={L('Закрыть', 'Закрити')} onClick={onClose} hidden={generating}>
              <X className="h-5 w-5" strokeWidth={1.75} />
            </IconButton>
          </div>

          <div
            className="h-2 overflow-hidden rounded-full bg-cloud-soft"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={STEP_COUNT}
            aria-valuenow={generating ? STEP_COUNT : step + 1}
            aria-label={L('Прогресс создания курса', 'Прогрес створення курсу')}
          >
            <motion.div
              className="h-full rounded-full bg-cloud-accent"
              initial={false}
              animate={{ width: `${progress * 100}%` }}
              transition={spring.soft}
            />
          </div>
        </div>

        {/* Содержимое шага */}
        <div className="relative flex-1 overflow-y-auto overflow-x-hidden">
          {generating ? (
            <motion.div
              className="h-full"
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={spring.soft}
            >
              {task && (
                <Generating
                  title={draft.title.trim()}
                  task={task}
                  usesAI={usesAI}
                  readsMaterials={readsMaterials}
                  stage={stage}
                  onDone={finish}
                  onRetry={startBuild}
                  onDemo={() => finish(buildDemoCourse(courseDraft()))}
                />
              )}
            </motion.div>
          ) : (
            <AnimatePresence mode="popLayout" custom={dir} initial={false}>
              <motion.div
                key={step}
                custom={dir}
                variants={slide}
                initial="enter"
                animate="center"
                exit="exit"
                transition={spring.soft}
                className="px-5 pb-6 pt-7"
              >
                {step === 0 && <StepSubject value={draft.title} onChange={(v) => update('title', v)} onSubmit={goNext} />}
                {step === 1 && <StepGrade value={draft.grade} onChange={(v) => update('grade', v)} />}
                {step === 2 && <StepCheckType value={draft.checkType} onChange={(v) => update('checkType', v)} />}
                {step === 3 && (
                  <StepDate
                    date={draft.date}
                    hours={draft.hours}
                    onDateChange={(v) => setDraft((d) => ({ ...d, date: v, hours: daysFromToday(v) === 1 ? d.hours : null }))}
                    onHoursChange={(v) => update('hours', v)}
                  />
                )}
                {step === 4 && (
                  <StepMaterials
                    items={draft.materials}
                    onAdd={(item) => setDraft((d) => ({ ...d, materials: [...d.materials, item] }))}
                    onUpdate={(id, item) =>
                      setDraft((d) => ({ ...d, materials: d.materials.map((m) => (m.id === id ? item : m)) }))
                    }
                    onRemove={(id) => setDraft((d) => ({ ...d, materials: d.materials.filter((m) => m.id !== id) }))}
                    notes={draft.notes}
                    onNotesChange={(v) => update('notes', v)}
                    engine={engineNow()}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          )}
        </div>

        {/* Нижняя кнопка */}
        {!generating && (
          <div
            className="shrink-0 border-t border-line bg-white px-5 pt-3"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 16px)' }}
          >
            <Button className="w-full" onClick={goNext} disabled={!valid}>
              {isLast ? (
                <>
                  <Sparkles className="h-5 w-5" strokeWidth={1.75} />
                  {L('Создать маршрут', 'Створити маршрут')}
                </>
              ) : (
                <>
                  {L('Дальше', 'Далі')}
                  <ArrowRight className="h-5 w-5" strokeWidth={1.75} />
                </>
              )}
            </Button>
          </div>
        )}
      </motion.div>
    </div>
  )
}

function IconButton({
  label,
  onClick,
  hidden,
  children,
}: {
  label: string
  onClick: () => void
  hidden: boolean
  children: ReactNode
}) {
  return (
    <motion.button
      type="button"
      aria-label={label}
      onClick={onClick}
      tabIndex={hidden ? -1 : 0}
      aria-hidden={hidden}
      initial={false}
      animate={{ opacity: hidden ? 0 : 1, scale: hidden ? 0.8 : 1 }}
      whileTap={{ scale: 0.9 }}
      transition={spring.snappy}
      className={`grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-cloud-mist text-ink-muted hover:text-cloud-deep ${
        hidden ? 'pointer-events-none' : ''
      }`}
    >
      {children}
    </motion.button>
  )
}

function plural(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10
  const m100 = n % 100
  if (m10 === 1 && m100 !== 11) return one
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few
  return many
}
