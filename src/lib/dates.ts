import { getLang, L } from './i18n'

/** Даты храним как локальный ключ YYYY-MM-DD — без часовых поясов и сюрпризов UTC. */
export type DateKey = string

const RU = {
  months: ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'],
  monthsGen: [
    'января',
    'февраля',
    'марта',
    'апреля',
    'мая',
    'июня',
    'июля',
    'августа',
    'сентября',
    'октября',
    'ноября',
    'декабря',
  ],
  weekdays: ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'],
  weekdaysShort: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'],
}
const UK = {
  months: [
    'Січень',
    'Лютий',
    'Березень',
    'Квітень',
    'Травень',
    'Червень',
    'Липень',
    'Серпень',
    'Вересень',
    'Жовтень',
    'Листопад',
    'Грудень',
  ],
  monthsGen: [
    'січня',
    'лютого',
    'березня',
    'квітня',
    'травня',
    'червня',
    'липня',
    'серпня',
    'вересня',
    'жовтня',
    'листопада',
    'грудня',
  ],
  weekdays: ['Неділя', 'Понеділок', 'Вівторок', 'Середа', 'Четвер', 'Пʼятниця', 'Субота'],
  weekdaysShort: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'],
}
const names = () => (getLang() === 'uk' ? UK : RU)
/** Названия месяцев и дней недели на текущем языке интерфейса */
export const monthNames = () => names().months
export const weekdaysShort = () => names().weekdaysShort

const pad = (n: number) => String(n).padStart(2, '0')

export function toKey(d: Date): DateKey {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function fromKey(key: DateKey): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function startOfToday(): Date {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), now.getDate())
}

export function addDays(d: Date, days: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days)
}

/** Сколько календарных дней от сегодня до даты. */
export function daysFromToday(key: DateKey): number {
  return Math.round((fromKey(key).getTime() - startOfToday().getTime()) / 86_400_000)
}

export function plural(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10
  const mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11) return one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few
  return many
}

/** «12 декабря» */
export function formatShort(key: DateKey): string {
  const d = fromKey(key)
  return `${d.getDate()} ${names().monthsGen[d.getMonth()]}`
}

/** «Пятница, 12 декабря» */
export function formatLong(key: DateKey): string {
  return `${names().weekdays[fromKey(key).getDay()]}, ${formatShort(key)}`
}

/** «завтра» / «через 5 дней» */
export function formatRelative(key: DateKey): string {
  const n = daysFromToday(key)
  if (n <= 0) return L('сегодня', 'сьогодні')
  if (n === 1) return L('завтра', 'завтра')
  if (n === 2) return L('послезавтра', 'післязавтра')
  return L(`через ${n} ${plural(n, 'день', 'дня', 'дней')}`, `через ${n} ${plural(n, 'день', 'дні', 'днів')}`)
}
