import { getLang, L } from './i18n'
import type { MaterialRef } from './materials/types'
import { ClipboardCheck, GraduationCap, ListChecks, PenLine, type LucideIcon } from 'lucide-react'
import type { SubtopicContent } from './content/types'
import type { DateKey } from './dates'

export type CheckType = 'test' | 'independent' | 'control' | 'exam'
export type PrepHours = 1 | 2 | 3 | 4

export interface Subtopic {
  id: string
  title: string
  /** День, на который запланировано занятие */
  day?: DateKey
  /** Контент, сгенерированный Claude. Нет — берётся демо-библиотека или шаблон. */
  content?: SubtopicContent
  /** Занятие пройдено (можно и раньше своего дня, и не по порядку) */
  done?: true
}

/** Следующее непройденное занятие по плану; все пройдены — длина списка. */
export function nextIndex(course: Pick<Course, 'subtopics'>): number {
  const i = course.subtopics.findIndex((s) => !s.done)
  return i === -1 ? course.subtopics.length : i
}

export interface CoursePicture {
  id: string
  /** Текст слайда или страницы, где стояла картинка */
  context: string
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
  /**
   * План Claude для подтем, которые ещё дописываются в фоне: фокус каждой подтемы и материалы ученика.
   * Удаляется, когда все уроки готовы.
   */
  aiPlan?: { focus: string[]; notes?: string }
  /** «Сундук награды» на тропинке уже открыт */
  chestClaimed?: boolean
  /** Кто собрал содержимое: gemini — ИИ; иначе демо-режим (шаблон или текст конспекта) */
  generatedBy?: 'gemini' | 'claude'
  /** Что ученик приложил к курсу (только список, без содержимого) */
  materials?: MaterialRef[]
  /** Картинки из презентаций ученика: сами файлы в IndexedDB (pictureStore), здесь — id и текст слайда */
  pictures?: CoursePicture[]
  createdAt: number
}

export const GRADE_MIN = 1
export const GRADE_MAX = 12

export const CHECK_TYPES: { id: CheckType; readonly label: string; readonly hint: string; icon: LucideIcon }[] = [
  {
    id: 'test',
    get label() {
      return L('Тест', 'Тест')
    },
    get hint() {
      return L('Варианты ответов', 'Варіанти відповідей')
    },
    icon: ListChecks,
  },
  {
    id: 'independent',
    get label() {
      return L('Самостоятельная', 'Самостійна')
    },
    get hint() {
      return L('Короткая проверка', 'Коротка перевірка')
    },
    icon: PenLine,
  },
  {
    id: 'control',
    get label() {
      return L('Контрольная', 'Контрольна')
    },
    get hint() {
      return L('Задачи и вопросы', 'Задачі й запитання')
    },
    icon: ClipboardCheck,
  },
  {
    id: 'exam',
    get label() {
      return L('Экзамен / Зачёт', 'Іспит / Залік')
    },
    get hint() {
      return L('Весь материал', 'Увесь матеріал')
    },
    icon: GraduationCap,
  },
]

export const checkTypeLabel = (id: CheckType) => CHECK_TYPES.find((c) => c.id === id)?.label ?? ''

export const PREP_HOURS: { value: PrepHours; readonly label: string }[] = [
  {
    value: 1,
    get label() {
      return L('1 час', '1 година')
    },
  },
  {
    value: 2,
    get label() {
      return L('2 часа', '2 години')
    },
  },
  {
    value: 3,
    get label() {
      return L('3 часа', '3 години')
    },
  },
  {
    value: 4,
    get label() {
      return L('4+ часа', '4+ години')
    },
  },
]

/** Быстрый выбор предмета на текущем языке */
export const subjectChips = () =>
  getLang() === 'uk'
    ? ['Біологія', 'Історія', 'Англійська', 'Математика', 'Фізика']
    : ['Биология', 'История', 'Английский', 'Математика', 'Физика']

export function gradeHint(grade: number): string {
  if (grade >= 10) return L('Режим профи: разберём все тонкости без зубрёжки', 'Режим профі: розберемо всі тонкощі без зубріння')
  if (grade >= 7) return L('Уверенный темп: чётко по делу', 'Впевнений темп: чітко по суті')
  if (grade >= 4)
    return L('Крепкая база: спокойно разберём основы шаг за шагом', 'Міцна база: спокійно розберемо основи крок за кроком')
  return L('Лёгкий старт: только самое главное, без перегруза', 'Легкий старт: тільки найголовніше, без перевантаження')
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
