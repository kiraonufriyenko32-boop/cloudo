import type { Course } from './courses'
import type { SubtopicContent } from './content/types'
import { generateSubtopic, type CourseRequest, type OutlineItem } from './gemini'
import { actions, getAppState } from './store'

/**
 * Фоновое дописывание уроков Gemini. Курс создаётся сразу после плана и первых уроков,
 * а остальные подтемы догружаются здесь — по две параллельно, пока ученик уже учится.
 * Если вкладку закрыли, недописанные уроки догрузятся при следующем открытии сайта
 * или сразу при нажатии на монетку.
 */

const inflight = new Map<string, Promise<SubtopicContent>>()
const CONCURRENCY = 2

export function requestOf(course: Course, notes?: string): CourseRequest {
  return {
    title: course.title,
    targetGrade: course.targetGrade,
    checkType: course.checkType,
    examDate: course.examDate,
    prepHours: course.prepHours,
    count: course.subtopics.length,
    notes,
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

  const task = generateSubtopic(requestOf(course, course.aiPlan?.notes), planOf(course), index, state.settings.apiKey)
    .then((content) => {
      // Курс могли удалить, пока Gemini думал.
      if (getAppState().courses.some((c) => c.id === courseId)) actions.setSubtopicContent(courseId, subtopic.id, content)
      return content
    })
    .finally(() => inflight.delete(key))
  inflight.set(key, task)
  return task
}

/** Сколько уроков курса ещё не готово. */
export const pendingCount = (course: Course) =>
  course.generatedBy === 'gemini' ? course.subtopics.filter((st) => !st.content).length : 0

/** Дописать все недостающие уроки во всех курсах Gemini (по порядку тропинки). */
export async function resumePending(): Promise<void> {
  if (!getAppState().settings.apiKey) return
  const jobs: { courseId: string; index: number }[] = []
  // Сначала активный курс — им пользуются прямо сейчас.
  const { courses, activeCourseId } = getAppState()
  const ordered = [...courses].sort((a, b) => Number(b.id === activeCourseId) - Number(a.id === activeCourseId))
  for (const c of ordered) {
    if (c.generatedBy !== 'gemini') continue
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
      } catch {
        /* не вышло — урок догрузится при нажатии на монетку */
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker))
}
