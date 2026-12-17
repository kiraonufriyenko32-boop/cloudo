import { addDays, toKey } from './dates'

/**
 * Игровые правила Cloudo: жизни, кристаллы, заморозка серии и недельные лиги.
 * Только чистые функции — их проверяют тесты, а хранилище и экраны лишь вызывают.
 */
export const MAX_HEARTS = 5
/** Одна жизнь восстанавливается каждые 5 часов. */
export const HEART_REGEN_MS = 5 * 60 * 60 * 1000
export const REFILL_COST = 350
export const FREEZE_COST = 200
export const MAX_FREEZES = 2
export const START_GEMS = 500
export const LESSON_GEMS = 5
export const PERFECT_BONUS_GEMS = 5
export const CHEST_GEMS = 50

export interface HeartState {
  hearts: number
  /** Момент, от которого отсчитывается восстановление следующей жизни */
  heartsAt: number
}

/** Жизни с учётом прошедшего времени. */
export function regenHearts(h: HeartState, now: number): HeartState {
  if (h.hearts >= MAX_HEARTS) return h
  const gained = Math.floor(Math.max(0, now - h.heartsAt) / HEART_REGEN_MS)
  if (gained <= 0) return h
  const hearts = Math.min(MAX_HEARTS, h.hearts + gained)
  return { hearts, heartsAt: h.heartsAt + gained * HEART_REGEN_MS }
}

/** Ошибка в уроке: минус одна жизнь; отсчёт восстановления стартует, если жизни были полными. */
export function loseHeart(h: HeartState, now: number): HeartState {
  const cur = regenHearts(h, now)
  if (cur.hearts <= 0) return cur
  return { hearts: cur.hearts - 1, heartsAt: cur.hearts >= MAX_HEARTS ? now : cur.heartsAt }
}

/** Сколько миллисекунд до следующей жизни (0 — жизни полные). */
export function nextHeartIn(h: HeartState, now: number): number {
  const cur = regenHearts(h, now)
  return cur.hearts >= MAX_HEARTS ? 0 : Math.max(0, cur.heartsAt + HEART_REGEN_MS - now)
}

/**
 * Заморозка серии: пропущенные дни перед сегодняшним закрываются купленными заморозками,
 * если за ними есть серия, которую стоит сохранить.
 */
export function applyFreezes(
  activeDays: string[],
  frozenDays: string[],
  freezes: number,
  today: Date,
): { frozenDays: string[]; freezes: number } {
  const covered = new Set([...activeDays, ...frozenDays])
  const missing: string[] = []
  let d = addDays(today, -1)
  while (!covered.has(toKey(d)) && missing.length < freezes) {
    missing.push(toKey(d))
    d = addDays(d, -1)
  }
  if (missing.length === 0 || !covered.has(toKey(d))) return { frozenDays, freezes }
  return { frozenDays: [...frozenDays, ...missing], freezes: freezes - missing.length }
}

// ---------- лиги ----------

/** Названия лиг по возрастанию: [русский, украинский]. */
export const LEAGUES: [string, string][] = [
  ['Бронзовая', 'Бронзова'],
  ['Серебряная', 'Срібна'],
  ['Золотая', 'Золота'],
  ['Сапфировая', 'Сапфірова'],
  ['Рубиновая', 'Рубінова'],
  ['Изумрудная', 'Смарагдова'],
  ['Аметистовая', 'Аметистова'],
  ['Жемчужная', 'Перлинна'],
  ['Обсидиановая', 'Обсидіанова'],
  ['Бриллиантовая', 'Діамантова'],
]
export const LEAGUE_COLORS = ['#B8875A', '#A3A9B0', '#D9A521', '#5A6778', '#D4575C', '#4F9768', '#9065B0', '#D9A0B8', '#4A4945', '#6FB8BC']
export const LEAGUE_SIZE = 20
export const PROMOTE = 5
export const DEMOTE = 5

/** Выдуманные соперники: в проекте один ученик, поэтому таблицу наполняют они. */
const RIVALS = [
  'Соломія', 'Марко', 'Дарина', 'Остап', 'Злата', 'Назар', 'Вероніка', 'Тимур', 'Яринка', 'Богдан',
  'Мілана', 'Арсен', 'Квітка', 'Данило', 'Єва', 'Лук’ян', 'Адріана', 'Матвій', 'Олеся',
]

export interface Rival {
  name: string
  xp: number
  me: boolean
}

/** Ключ недели — дата её понедельника. */
export function weekKey(d: Date): string {
  const day = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  return toKey(addDays(day, -((day.getDay() + 6) % 7)))
}

/** Какая доля недели уже прошла (0…1). */
export function weekFraction(now: Date): number {
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const monday = addDays(day, -((day.getDay() + 6) % 7))
  return Math.min(1, Math.max(0, (now.getTime() - monday.getTime()) / (7 * 24 * 60 * 60 * 1000)))
}

function rand(seed: string): number {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return ((h >>> 0) % 10_000) / 10_000
}

/** Таблица лиги: соперники набирают очки в течение недели, ученик — своими уроками. */
export function standings(week: string, tier: number, myXp: number, fraction: number, myName: string): Rival[] {
  const bots: Rival[] = RIVALS.slice(0, LEAGUE_SIZE - 1).map((name, i) => {
    const target = 30 + rand(`${week}:${tier}:${i}`) * (220 + tier * 60)
    const pace = 0.6 + rand(`${week}:${i}:pace`) * 0.8
    return { name, xp: Math.round((target * Math.pow(fraction, pace)) / 5) * 5, me: false }
  })
  return [...bots, { name: myName, xp: myXp, me: true }].sort((a, b) => b.xp - a.xp || Number(b.me) - Number(a.me))
}

export const rankOf = (list: Rival[]): number => list.findIndex((r) => r.me) + 1

/** Итог недели: первые PROMOTE мест поднимаются, последние DEMOTE опускаются; без очков лига не меняется. */
export function settleTier(tier: number, rank: number, myXp: number): number {
  if (myXp <= 0) return tier
  if (rank <= PROMOTE) return Math.min(LEAGUES.length - 1, tier + 1)
  if (rank > LEAGUE_SIZE - DEMOTE) return Math.max(0, tier - 1)
  return tier
}
