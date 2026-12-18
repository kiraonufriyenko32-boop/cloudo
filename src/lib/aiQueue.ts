import type { Course } from './courses'
import type { SubtopicContent } from './content/types'
import { activeEngine, generateSubtopic, isFatalAiError } from './ai'
import type { CourseRequest, OutlineItem } from './prompts'
import { actions, getAppState } from './store'

/**
 * Фоновое дописывание уроков Claude — экономно: заранее готовим только текущее занятие
 * и одно следующее. Остальные пишутся, когда ученик до них доходит (или сразу при
 * открытии занятия раньше срока). Так лимиты Claude уходят только на то, что проходят.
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

/** Сколько занятий готовим заранее: текущее непройденное и одно следующее. */
const AHEAD = 2

/** Индексы занятий, которые стоит подготовить заранее (непройденные, по порядку плана). */
export function aheadIndices(course: Course): number[] {
  if (!course.generatedBy) return []
  return course.subtopics
    .map((st, i) => ({ st, i }))
    .filter(({ st }) => !st.done)
    .slice(0, AHEAD)
    .filter(({ st }) => !st.content)
    .map(({ i }) => i)
}

/** Сколько занятий Claude готовит прямо сейчас (из окна «текущее + следующее»). */
export const pendingCount = (course: Course) => aheadIndices(course).length

/** Подготовить ближайшие занятия во всех курсах Claude (текущее и следующее). */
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
    aheadIndices(c).forEach((index) => jobs.push({ courseId: c.id, index }))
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
