import { splitTitle, type Course } from '../courses'
import { BIOLOGY } from './biology'
import { BIOLOGY_PRACTICE } from './biologyQuiz'
import { ensureFull } from './derive'
import { HISTORY } from './history'
import { HISTORY_PRACTICE } from './historyQuiz'
import { templateContent } from './template'
import type { FullContent, SubtopicContent } from './types'

type Library = Record<string, SubtopicContent>

const merge = (base: Library, extra: Record<string, Pick<FullContent, 'quiz' | 'practice'>>): Library =>
  Object.fromEntries(Object.entries(base).map(([title, c]) => [title, { ...c, ...extra[title] }]))

const DEMO_LIBRARY: Record<string, Library> = {
  'Биология: Клетка': merge(BIOLOGY, BIOLOGY_PRACTICE),
  'История: Киевская Русь': merge(HISTORY, HISTORY_PRACTICE),
}

/**
 * Контент подтемы со всеми 4 этапами урока: сначала сгенерированный (Gemini / конспект),
 * затем встроенная демо-библиотека, иначе — умный шаблон. Недостающие этапы добираются из материала.
 */
export function getSubtopicContent(course: Course, index: number): FullContent {
  const subtopic = course.subtopics[index]
  const prefix = `${course.id}:${subtopic.id}`
  if (subtopic.content) return ensureFull(subtopic.content, prefix)
  const demo = DEMO_LIBRARY[course.title]?.[subtopic.title]
  if (demo) return ensureFull(demo, prefix)
  const { subject, topic } = splitTitle(course.title)
  return templateContent(topic ?? subject, subtopic.title, index, course.subtopics.length)
}
