/**
 * Правила плана до проверки. Тему не делим на подтемы — её делят на занятия по дням.
 * Чистые функции без браузерных API: их использует и сервер (подсказки ИИ), и экран плана.
 */

/** Больше занятий на одну тему не ставим, даже если до проверки далеко. */
export const MAX_SESSIONS = 6

/**
 * Сколько занятий максимум можно запланировать.
 * Проверка сегодня или завтра (на подготовку — часы) — одно занятие, всё за раз.
 * Иначе — не больше одного занятия в день и не больше MAX_SESSIONS; минимум два.
 */
export function maxSessions(daysLeft: number): number {
  if (!(daysLeft > 1)) return 1
  return Math.min(MAX_SESSIONS, Math.floor(daysLeft))
}

/**
 * В какие дни заниматься: смещения от сегодня. Первое занятие — сегодня,
 * последнее — накануне проверки, остальные — равномерно между ними.
 */
export function sessionOffsets(daysLeft: number, sessions: number): number[] {
  const n = Math.max(1, Math.min(Math.floor(sessions), maxSessions(daysLeft)))
  if (n === 1) return [0]
  const last = Math.floor(daysLeft) - 1
  return Array.from({ length: n }, (_, i) => Math.round((i * last) / (n - 1)))
}

/** Размер единственного занятия «всё за раз»: чем больше часов и материала, тем он больше. */
export function singleSessionSize(prepHours: number | null, notesLength: number): { slides: number; cards: number; quiz: number } {
  const byHours = prepHours === null ? 4 : prepHours >= 3 ? 6 : prepHours === 2 ? 5 : 4
  const slides = notesLength > 0 && notesLength < 1200 ? Math.min(byHours, 4) : byHours
  return { slides, cards: slides + 4, quiz: slides + 1 }
}
