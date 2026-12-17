import { newId, type CheckType, type PrepHours, type Subtopic } from './courses'
import { addDays, daysFromToday, startOfToday, toKey, type DateKey } from './dates'
import { maxSessions, sessionOffsets } from './studyPlan'

/**
 * Каркас маршрута для демо-режима без ключа. Названия подтем — учебный контент,
 * поэтому они на украинском (с Gemini подтемы генерируются под конкретную тему).
 */
const BASE_STEPS = [
  'Головні поняття',
  'Ключові визначення',
  'Як це влаштовано',
  'Приклади і зв’язки',
  'Типові пастки',
  'Розбір завдань',
]

const FINAL_STEP: Record<CheckType, string> = {
  test: 'Пробний тест',
  independent: 'Міні-самостійна',
  control: 'Пробна контрольна',
  exam: 'Генеральна репетиція',
}

/** Занятия демо-курса: столько же дней, сколько разрешает план (см. studyPlan). */
export function buildSubtopics(checkType: CheckType, examDate: DateKey, _prepHours: PrepHours | null): Subtopic[] {
  const n = maxSessions(daysFromToday(examDate))
  const titles = n === 1 ? [FINAL_STEP[checkType]] : [...BASE_STEPS.slice(0, n - 1), FINAL_STEP[checkType]]
  return titles.map((title) => ({ id: newId(), title }))
}

/** Расставить занятия по дням: первое — сегодня, последнее — накануне проверки. */
export function withDays<T extends Subtopic>(subtopics: T[], examDate: DateKey): T[] {
  const offsets = sessionOffsets(daysFromToday(examDate), subtopics.length)
  const today = startOfToday()
  return subtopics.map((st, i) => ({ ...st, day: toKey(addDays(today, offsets[Math.min(i, offsets.length - 1)])) }))
}
