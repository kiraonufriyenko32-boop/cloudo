import { AnimatePresence, motion, useAnimationControls } from 'framer-motion'
import { Cloud } from 'lucide-react'
import { useEffect } from 'react'
import { onHomeReceive } from '../lib/events'
import { L } from '../lib/i18n'
import { spring } from '../lib/motion'
import { playPop } from '../lib/sound'
import { selectMistakeCount, useAppState } from '../lib/store'
import { TABS, type TabId } from '../lib/tabs'

/** Иконки вкладок одного спокойного цвета. */
const TAB_COLOR: Record<TabId, { icon: string }> = {
  home: { icon: 'text-ink-muted' },
  review: { icon: 'text-ink-muted' },
  notes: { icon: 'text-ink-muted' },
  mistakes: { icon: 'text-ink-muted' },
  profile: { icon: 'text-ink-muted' },
  settings: { icon: 'text-ink-muted' },
}

interface SidebarProps {
  active: TabId
  onChange: (id: TabId) => void
}

/** Левый сайдбар навигации на широких экранах (ПК, iPad в альбомной ориентации). */
export function Sidebar({ active, onChange }: SidebarProps) {
  const receive = useAnimationControls()
  const mistakeCount = useAppState(selectMistakeCount)

  // Карточка итогов «падает» в пункт «Главная» — иконка мягко подпрыгивает.
  useEffect(
    () =>
      onHomeReceive(() => {
        void receive.start({ scale: [1, 1.2, 1], transition: { duration: 0.36, times: [0, 0.4, 1], ease: 'easeOut' } })
      }),
    [receive],
  )

  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-line bg-paper px-3 pb-6 pt-5 lg:flex">
      <a href="#" className="mb-6 flex items-center gap-2.5 px-2.5" aria-label={L('Cloudo — на главную', 'Cloudo — на головну')}>
        <motion.span
          className="grid h-7 w-7 place-items-center rounded-md bg-brand"
          whileTap={{ scale: 0.94 }}
          transition={spring.bouncy}
        >
          <Cloud className="h-4 w-4 text-white" strokeWidth={2} fill="currentColor" />
        </motion.span>
        <span className="text-[16px] font-semibold tracking-tight text-brand">Cloudo</span>
      </a>

      <nav aria-label={L('Основная навигация', 'Основна навігація')}>
        <ul className="space-y-0.5">
          {TABS.map(({ id, label, icon: Icon }) => {
            const isActive = id === active
            const color = TAB_COLOR[id]
            return (
              <li key={id}>
                <motion.button
                  type="button"
                  onClick={() => {
                    if (!isActive) playPop()
                    onChange(id)
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  whileTap={{ scale: 0.98 }}
                  transition={spring.snappy}
                  className={`relative flex min-h-[34px] w-full items-center gap-2.5 rounded-md px-2.5 text-left text-[14px] transition-colors ${
                    isActive ? 'font-medium text-ink' : 'text-ink-muted hover:bg-slate-200/60'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="sidebar-active"
                      className="absolute inset-0 rounded-md bg-slate-200/80"
                      transition={spring.snappy}
                      aria-hidden
                    />
                  )}
                  <span className={`relative grid h-5 w-5 shrink-0 place-items-center`}>
                    <motion.span className="block" data-tab-icon={id} animate={id === 'home' ? receive : undefined}>
                      <Icon className={`h-[18px] w-[18px] ${color.icon}`} strokeWidth={1.75} />
                    </motion.span>
                    {id === 'mistakes' && (
                      <AnimatePresence>
                        {mistakeCount > 0 && (
                          <motion.span
                            key={mistakeCount}
                            className="absolute -right-2.5 -top-2 grid h-4 min-w-[16px] place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold leading-none text-white ring-2 ring-paper"
                            initial={{ scale: 0.4, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.4, opacity: 0 }}
                            transition={spring.bouncy}
                            aria-label={L(`Ошибок: ${mistakeCount}`, `Помилок: ${mistakeCount}`)}
                          >
                            {mistakeCount > 99 ? '99+' : mistakeCount}
                          </motion.span>
                        )}
                      </AnimatePresence>
                    )}
                  </span>
                  <span className="relative">{label}</span>
                </motion.button>
              </li>
            )
          })}
        </ul>
      </nav>
    </aside>
  )
}
