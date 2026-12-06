import type { MaterialRef } from './materials/types'
import {
  ClipboardCheck,
  GraduationCap,
  ListChecks,
  PenLine,
  type LucideIcon,
} from 'lucide-react'
import type { SubtopicContent } from './content/types'
import type { DateKey } from './dates'

export type CheckType = 'test' | 'independent' | 'control' | 'exam'
export type PrepHours = 1 | 2 | 3 | 4

export interface Subtopic {
  id: string
  title: string
  /** Контент, сгенерированный Gemini. Нет — берётся демо-библиотека или шаблон. */
  content?: SubtopicContent
}

export interface Course {
  id: string
  /** Полное название, как ввёл пользователь: «Биология: Строение клетки» */
  title: string
  /** Целевая оценка по 12-балльной шкале */
  targetGrade: number
  checkType: CheckType
  examDate: DateKey
  /** Часы на подготовку — только если проверка завтра */
  prepHours: PrepHours | null
  /** Маршрут: подтемы по порядку */
  subtopics: Subtopic[]
  /** Сколько подтем пройдено. Монетка с индексом progress — текущая. */
  progress: number
  /** Демо-курс из старых версий — при загрузке такие курсы удаляются */
  demo?: boolean
  /** Курс построен по конспекту пользователя */
  fromNotes?: boolean
  /** Кто собрал содержимое: gemini — ИИ; иначе демо-режим (шаблон или текст конспекта) */
  generatedBy?: 'gemini'
  /** Что ученик приложил к курсу (только список, без содержимого) */
  materials?: MaterialRef[]
  createdAt: number
}

export const GRADE_MIN = 1
export const GRADE_MAX = 12

export const CHECK_TYPES: { id: CheckType; label: string; hint: string; icon: LucideIcon }[] = [
  { id: 'test', label: 'Тест', hint: 'Варианты ответов', icon: ListChecks },
  { id: 'independent', label: 'Самостоятельная', hint: 'Короткая проверка', icon: PenLine },
  { id: 'control', label: 'Контрольная', hint: 'Задачи и вопросы', icon: ClipboardCheck },
  { id: 'exam', label: 'Экзамен / Зачёт', hint: 'Весь материал', icon: GraduationCap },
]

export const checkTypeLabel = (id: CheckType) =>
  CHECK_TYPES.find((c) => c.id === id)?.label ?? ''

export const PREP_HOURS: { value: PrepHours; label: string }[] = [
  { value: 1, label: '1 час' },
  { value: 2, label: '2 часа' },
  { value: 3, label: '3 часа' },
  { value: 4, label: '4+ часа' },
]

export const SUBJECT_CHIPS = ['Биология', 'История', 'Английский', 'Математика', 'Физика']

export function gradeHint(grade: number): string {
  if (grade >= 10) return 'Режим профи: разберём все тонкости без зубрёжки'
  if (grade >= 7) return 'Уверенный темп: чётко по делу'
  if (grade >= 4) return 'Крепкая база: спокойно разберём основы шаг за шагом'
  return 'Лёгкий старт: только самое главное, без перегруза'
}

/** «Биология: Строение клетки» → { subject: «Биология», topic: «Строение клетки» } */
export function splitTitle(title: string): { subject: string; topic: string | null } {
  const i = title.indexOf(':')
  if (i === -1) return { subject: title.trim(), topic: null }
  const subject = title.slice(0, i).trim()
  const topic = title.slice(i + 1).trim()
  if (!subject) return { subject: topic, topic: null }
  return { subject, topic: topic || null }
}

export function newId(): string {
  try {
    return crypto.randomUUID()
  } catch {
    return `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
  }
}
