import type { Course } from './courses'
import type { SubtopicContent } from './content/types'
import { activeEngine, generateSubtopic, isFatalAiError } from './ai'
import type { CourseRequest, OutlineItem } from './prompts'
import { actions, getAppState } from './store'

/**
 * Фоновое дописывание уроков Claude. Курс создаётся сразу после плана и первых уроков,
 * а остальные подтемы догружаются здесь — по две параллельно, пока ученик уже учится.
 * Если вкладку закрыли, недописанные уроки догрузятся при следующем открытии сайта
 * или сразу при открытии занятия.
 */

const inflight = new Map<string, Promise<SubtopicContent>>()
const CONCURRENCY = 2
let running: Promise<void> | null = null

export function requestOf(course: Course, notes?: string): CourseRequest {
  return {
    title: course.title,
    targetGrade: course.targetGrade,
    checkType: course.checkType,
    examDate: course.examDate,
    prepHours: course.prepHours,
    count: course.subtopics.length,
    notes,
    pictures: course.pictures?.map((p) => p.context),
  }
}

const planOf = (course: Course): OutlineItem[] =>
  course.subtopics.map((st, i) => ({ title: st.title, focus: course.aiPlan?.focus[i] ?? '' }))

/** Сгенерировать урок подтемы (или дождаться уже идущей генерации) и сохранить его. */
export function ensureSubtopic(courseId: string, index: number): Promise<SubtopicContent> {
  const state = getAppState()
  const course = state.courses.find((c) => c.id === courseId)
  const subtopic = course?.subtopics[index]
  if (!course || !subtopic) return Promise.reject(new Error('no-course'))
  if (subtopic.content) return Promise.resolve(subtopic.content)

  const key = `${courseId}:${subtopic.id}`
  const running = inflight.get(key)
  if (running) return running

  const task = activeEngine()
    .then((engine) => {
      if (!engine) throw new Error('no-engine')
      return generateSubtopic(engine, requestOf(course, course.aiPlan?.notes), planOf(course), index)
    })
    .then((content) => {
      // Курс могли удалить, пока Claude думал.
      if (getAppState().courses.some((c) => c.id === courseId)) actions.setSubtopicContent(courseId, subtopic.id, content)
      return content
    })
    .finally(() => inflight.delete(key))
  inflight.set(key, task)
  return task
}

/** Сколько уроков курса ещё не готово. */
export const pendingCount = (course: Course) => (course.generatedBy ? course.subtopics.filter((st) => !st.content).length : 0)

/** Дописать все недостающие уроки во всех курсах Claude (по порядку плана). */
let again = false

export function resumePending(): Promise<void> {
  // Один проход за раз. Если позвали во время прохода (например, создан новый курс) —
  // после него будет ещё один, чтобы подхватить новые уроки.
  if (running) {
    again = true
    return running
  }
  running = (async () => {
    do {
      again = false
      await runPending()
    } while (again)
  })().finally(() => (running = null))
  return running
}

async function runPending(): Promise<void> {
  if (!(await activeEngine())) return
  const jobs: { courseId: string; index: number }[] = []
  // Сначала активный курс — им пользуются прямо сейчас.
  const { courses, activeCourseId } = getAppState()
  const ordered = [...courses].sort((a, b) => Number(b.id === activeCourseId) - Number(a.id === activeCourseId))
  for (const c of ordered) {
    if (!c.generatedBy) continue
    c.subtopics.forEach((st, i) => {
      if (!st.content) jobs.push({ courseId: c.id, index: i })
    })
  }
  let next = 0
  const worker = async () => {
    while (next < jobs.length) {
      const job = jobs[next++]
      try {
        await ensureSubtopic(job.courseId, job.index)
      } catch (e) {
        // Лимит, отказ или нет доступа — не долбим модель дальше; урок догрузится при открытии занятия.
        if (isFatalAiError(e)) return
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker))
}
