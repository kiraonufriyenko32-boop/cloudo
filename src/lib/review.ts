/**
 * Умное повторение: карточка возвращается через 1, 3 и 7 дней, пока не запомнится.
 * Чистые правила без браузерных API; хранит и показывает их store и экран «Повторение».
 */
export const REVIEW_INTERVALS = [1, 3, 7] as const

export interface ReviewStep {
  /** Сколько повторений подряд уже пройдено успешно (0–2) */
  stage: number
  /** Через сколько дней показать карточку снова */
  inDays: number
}

/** Карточка только что выучена на занятии: первое повторение — завтра. */
export const firstReview = (): ReviewStep => ({ stage: 0, inDays: REVIEW_INTERVALS[0] })

/**
 * Ответ на повторении. «Знаю» — следующий, более длинный интервал; после третьего
 * успешного повторения карточка запомнена (null). «Не помню» — всё сначала, завтра.
 */
export function nextReview(stage: number, known: boolean): ReviewStep | null {
  if (!known) return firstReview()
  const next = Math.max(0, Math.floor(stage)) + 1
  if (next >= REVIEW_INTERVALS.length) return null
  return { stage: next, inDays: REVIEW_INTERVALS[next] }
}
