import { newId, type CheckType, type Course, type PrepHours, type Subtopic } from './courses'
import { addDays, daysFromToday, startOfToday, toKey, type DateKey } from './dates'

/**
 * Базовый каркас маршрута. На шаге с Gemini API подтемы будут генерироваться под конкретную тему,
 * а этот план останется фоллбэком для демо-режима без ключа.
 */
const BASE_STEPS = [
  'Главные понятия',
  'Ключевые определения',
  'Как это устроено',
  'Примеры и связи',
  'Типичные ловушки',
  'Разбор заданий',
]

const FINAL_STEP: Record<CheckType, string> = {
  test: 'Пробный тест',
  independent: 'Мини-самостоятельная',
  control: 'Пробная контрольная',
  exam: 'Генеральная репетиция',
}

/** Длина маршрута зависит от того, сколько времени осталось. */
function routeLength(examDate: DateKey, prepHours: PrepHours | null): number {
  const days = daysFromToday(examDate)
  if (days <= 1) return 2 + (prepHours ?? 2) // 1 ч → 3 подтемы … 4+ ч → 6
  if (days <= 3) return 5
  if (days <= 7) return 6
  return 7
}

export function buildSubtopics(checkType: CheckType, examDate: DateKey, prepHours: PrepHours | null): Subtopic[] {
  const n = routeLength(examDate, prepHours)
  const titles = [...BASE_STEPS.slice(0, n - 1), FINAL_STEP[checkType]]
  return titles.map((title) => ({ id: newId(), title }))
}

const toSubtopics = (titles: string[]): Subtopic[] => titles.map((title) => ({ id: newId(), title }))

const inDays = (n: number) => toKey(addDays(startOfToday(), n))

/** Демо-курсы, чтобы главный экран не был пустым при первом запуске. */
export function demoCourses(): Course[] {
  const now = Date.now()
  return [
    {
      id: newId(),
      title: 'Биология: Клетка',
      targetGrade: 10,
      checkType: 'control',
      examDate: inDays(5),
      prepHours: null,
      subtopics: toSubtopics([
        'Клеточная теория',
        'Мембрана и транспорт',
        'Ядро и ДНК',
        'Митохондрии и энергия',
        'Хлоропласты и фотосинтез',
        'Деление клетки',
        'Пробная контрольная',
      ]),
      progress: 2,
      demo: true,
      createdAt: now,
    },
    {
      id: newId(),
      title: 'История: Киевская Русь',
      targetGrade: 9,
      checkType: 'test',
      examDate: inDays(9),
      prepHours: null,
      subtopics: toSubtopics([
        'Образование государства',
        'Первые князья',
        'Крещение Руси',
        'Расцвет при Ярославе',
        'Раздробленность',
        'Пробный тест',
      ]),
      progress: 0,
      demo: true,
      createdAt: now - 1,
    },
  ]
}
