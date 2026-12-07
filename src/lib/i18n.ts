/**
 * Язык интерфейса: русский (как было) или украинский. Учебный контент всегда украинский.
 * L('рус', 'укр') возвращает строку на текущем языке. При смене языка приложение
 * перемонтируется (см. main.tsx), поэтому все тексты сразу перерисовываются.
 */
export type Lang = 'ru' | 'uk'

let current: Lang = 'uk'

export function setCurrentLang(lang: Lang) {
  current = lang
  if (typeof document !== 'undefined') document.documentElement.lang = lang
}

export const getLang = (): Lang => current

/** Строка на текущем языке интерфейса. */
export const L = (ru: string, uk: string): string => (current === 'uk' ? uk : ru)

/** Локаль для Intl (даты, числа). */
export const locale = (): string => (current === 'uk' ? 'uk-UA' : 'ru-RU')

/** Склонение по числу: plural(5, ['день','дня','дней']) — формы одинаковы по правилам для ru и uk. */
export function plural(n: number, forms: [string, string, string]): string {
  const m10 = n % 10
  const m100 = n % 100
  if (m10 === 1 && m100 !== 11) return forms[0]
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return forms[1]
  return forms[2]
}
