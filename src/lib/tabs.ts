import { House, RotateCcw, Settings, UserRound, type LucideIcon } from 'lucide-react'

export type TabId = 'home' | 'mistakes' | 'profile' | 'settings'

export interface TabConfig {
  id: TabId
  label: string
  icon: LucideIcon
}

export const TABS: TabConfig[] = [
  { id: 'home', label: 'Главная', icon: House },
  { id: 'mistakes', label: 'Ошибки', icon: RotateCcw },
  { id: 'profile', label: 'Профиль', icon: UserRound },
  { id: 'settings', label: 'Настройки', icon: Settings },
]
