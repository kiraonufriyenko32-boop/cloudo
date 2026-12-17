import { L } from '../lib/i18n'
import { AnimatePresence, motion, useAnimationControls } from 'framer-motion'
import { useEffect } from 'react'
import { onHomeReceive } from '../lib/events'
import { spring } from '../lib/motion'
import { playPop } from '../lib/sound'
import { selectMistakeCount, useAppState } from '../lib/store'
import { TABS, type TabId } from '../lib/tabs'

interface TabBarProps {
  active: TabId
  onChange: (id: TabId) => void
}

export function TabBar({ active, onChange }: TabBarProps) {
  // Когда карточка итогов «падает» в домик — иконка мягко подпрыгивает, принимая её.
  const receive = useAnimationControls()
  const mistakeCount = useAppState(selectMistakeCount)
  useEffect(
    () =>
      onHomeReceive(() => {
        void receive.start({
          scale: [1, 1.2, 1],
          transition: { duration: 0.36, times: [0, 0.4, 1], ease: 'easeOut' },
        })
      }),
    [receive],
  )

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 flex justify-center border-t border-line bg-white px-3 lg:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      aria-label={L('Основная навигация', 'Основна навігація')}
    >
      <ul className="flex w-full max-w-md items-stretch gap-0.5 py-2">
        {TABS.map(({ id, label, icon: Icon }) => {
          const isActive = id === active
          return (
            <li key={id} className="flex-1">
              <motion.button
                type="button"
                onClick={() => {
                  if (!isActive) playPop()
                  onChange(id)
                }}
                aria-current={isActive ? 'page' : undefined}
                className="relative flex h-12 w-full flex-col items-center justify-center rounded-lg"
                aria-label={label}
                whileTap={{ scale: 0.92 }}
                transition={spring.snappy}
              >
                {isActive && (
                  <motion.span
                    layoutId="tab-pill"
                    className="absolute inset-0 rounded-md bg-slate-100"
                    transition={spring.bouncy}
                  />
                )}
                <motion.span
                  className="relative"
                  animate={{ scale: 1 }}
                  transition={spring.bouncy}
                >
                  <motion.span className="block" data-tab-icon={id} animate={id === 'home' ? receive : undefined}>
                    <Icon
                      className={`h-[22px] w-[22px] transition-colors duration-200 ${
                        isActive ? 'text-ink' : 'text-ink-faint'
                      }`}
                      strokeWidth={isActive ? 2 : 1.75}
                    />
                  </motion.span>
                  {id === 'mistakes' && (
                    <AnimatePresence>
                      {mistakeCount > 0 && (
                        <motion.span
                          key={mistakeCount}
                          className="absolute -right-3 -top-2 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-rose-500 px-1 text-[11px] font-semibold leading-none text-white ring-2 ring-white"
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
                </motion.span>
              </motion.button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
