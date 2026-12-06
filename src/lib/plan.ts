import { newId, type CheckType, type PrepHours, type Subtopic } from './courses'
import { daysFromToday, type DateKey } from './dates'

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
