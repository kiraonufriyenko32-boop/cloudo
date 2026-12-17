import type { Course } from './courses'
import { addDays, startOfToday, toKey } from './dates'

/** Серия дней подряд: считается до сегодня, а если сегодня ещё не занимались — до вчера. */
export function streakDays(activeDays: string[]): number {
  const days = new Set(activeDays)
  let cursor = startOfToday()
  if (!days.has(toKey(cursor))) cursor = addDays(cursor, -1)
  let streak = 0
  while (days.has(toKey(cursor))) {
    streak++
    cursor = addDays(cursor, -1)
  }
  return streak
}

/** Пройдено подтем (вжатых монеток) и общий прогресс по всем курсам. */
export function courseTotals(courses: Course[]) {
  const done = courses.reduce((sum, c) => sum + c.progress, 0)
  const total = courses.reduce((sum, c) => sum + c.subtopics.length, 0)
  return { done, total, percent: total === 0 ? 0 : Math.round((done / total) * 100) }
}

/** Серия с учётом дней, закрытых заморозкой. */
export const streakOf = (stats: { activeDays: string[]; frozenDays: string[] }): number =>
  streakDays([...stats.activeDays, ...stats.frozenDays])
