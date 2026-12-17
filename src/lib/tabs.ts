import { L } from './i18n'
import { CalendarClock, House, NotebookPen, RotateCcw, Settings, UserRound, type LucideIcon } from 'lucide-react'

export type TabId = 'home' | 'review' | 'notes' | 'mistakes' | 'profile' | 'settings'

export interface TabConfig {
  id: TabId
  /** Подпись на текущем языке (геттер — язык может смениться) */
  readonly label: string
  icon: LucideIcon
}

export const TABS: TabConfig[] = [
  {
    id: 'home',
    get label() {
      return L('Обучение', 'Навчання')
    },
    icon: House,
  },
  {
    id: 'review',
    get label() {
      return L('Повторение', 'Повторення')
    },
    icon: CalendarClock,
  },
  {
    id: 'notes',
    get label() {
      return L('Заметки', 'Нотатки')
    },
    icon: NotebookPen,
  },
  {
    id: 'mistakes',
    get label() {
      return L('Ошибки', 'Помилки')
    },
    icon: RotateCcw,
  },
  {
    id: 'profile',
    get label() {
      return L('Профиль', 'Профіль')
    },
    icon: UserRound,
  },
  {
    id: 'settings',
    get label() {
      return L('Настройки', 'Налаштування')
    },
    icon: Settings,
  },
]
