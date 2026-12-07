import { AnimatePresence, motion, useAnimationControls } from 'framer-motion'
import { Cloud } from 'lucide-react'
import { useEffect } from 'react'
import { onHomeReceive } from '../lib/events'
import { L } from '../lib/i18n'
import { spring } from '../lib/motion'
import { playPop } from '../lib/sound'
import { selectMistakeCount, useAppState } from '../lib/store'
import { TABS, type TabId } from '../lib/tabs'

/** Свой цвет иконки у каждой вкладки — как в Duolingo. */
const TAB_COLOR: Record<TabId, { icon: string; bg: string }> = {
  home: { icon: 'text-sky-500', bg: 'bg-sky-100' },
  mistakes: { icon: 'text-orange-500', bg: 'bg-orange-100' },
  profile: { icon: 'text-violet-500', bg: 'bg-violet-100' },
  settings: { icon: 'text-slate-500', bg: 'bg-slate-100' },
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
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r-2 border-cloud-soft bg-white px-4 pb-6 pt-7 lg:flex">
      <a href="#" className="mb-8 flex items-center gap-3 px-3" aria-label={L('Cloudo — на главную', 'Cloudo — на головну')}>
        <motion.span
          className="grid h-12 w-12 place-items-center rounded-2xl bg-cloud-soft"
          whileHover={{ rotate: -8, scale: 1.06 }}
          whileTap={{ scale: 0.92 }}
          transition={spring.bouncy}
        >
          <Cloud className="h-7 w-7 text-cloud-accent" strokeWidth={2.5} fill="currentColor" />
        </motion.span>
        <span className="text-[28px] font-extrabold tracking-tight text-cloud-accent">Cloudo</span>
      </a>

      <nav aria-label={L('Основная навигация', 'Основна навігація')}>
        <ul className="space-y-2">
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
                  whileTap={{ scale: 0.97 }}
                  transition={spring.snappy}
                  className={`flex min-h-[56px] w-full items-center gap-3 rounded-2xl border-2 px-2.5 text-left text-[14px] font-extrabold uppercase tracking-wide transition-colors ${
                    isActive ? 'border-sky-300 bg-sky-50 text-sky-600' : 'border-transparent text-ink-muted hover:bg-cloud-mist'
                  }`}
                >
                  <span className={`relative grid h-10 w-10 shrink-0 place-items-center rounded-xl ${color.bg}`}>
                    <motion.span className="block" data-tab-icon={id} animate={id === 'home' ? receive : undefined}>
                      <Icon className={`h-6 w-6 ${color.icon}`} strokeWidth={2.5} />
                    </motion.span>
                    {id === 'mistakes' && (
                      <AnimatePresence>
                        {mistakeCount > 0 && (
                          <motion.span
                            key={mistakeCount}
                            className="absolute -right-2 -top-2 grid h-5 min-w-[20px] place-items-center rounded-full bg-rose-500 px-1 text-[11px] font-extrabold leading-none text-white ring-2 ring-white"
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
                  {label}
                </motion.button>
              </li>
            )
          })}
        </ul>
      </nav>
    </aside>
  )
}
