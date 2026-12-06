import { splitTitle, type Course } from '../courses'
import { ensureFull } from './derive'
import { templateContent } from './template'
import type { FullContent } from './types'

/**
 * Контент подтемы со всеми 4 этапами урока: сгенерированный (Gemini / конспект),
 * иначе — демо-шаблон. Недостающие этапы добираются из материала.
 */
export function getSubtopicContent(course: Course, index: number): FullContent {
  const subtopic = course.subtopics[index]
  if (subtopic.content) return ensureFull(subtopic.content, `${course.id}:${subtopic.id}`)
  const { subject, topic } = splitTitle(course.title)
  return templateContent(topic ?? subject, subtopic.title, index, course.subtopics.length)
}
