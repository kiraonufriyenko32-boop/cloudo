import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { useCallback, useState } from 'react'
import { Header } from './Header'
import { Sidebar } from './Sidebar'
import { TabBar } from './TabBar'
import { Toaster } from './Toaster'
import { Wizard } from './wizard/Wizard'
import { screenVariants, spring, stagger } from '../lib/motion'
import { TABS, type TabId } from '../lib/tabs'
import { HomeScreen } from '../screens/HomeScreen'
import { NotesScreen } from '../screens/NotesScreen'
import { ReviewScreen } from '../screens/ReviewScreen'
import { MistakesScreen } from '../screens/MistakesScreen'
import { ProfileScreen } from '../screens/ProfileScreen'
import { SettingsScreen } from '../screens/SettingsScreen'

const indexOf = (id: TabId) => TABS.findIndex((t) => t.id === id)
/** Вкладка переживает перемонтирование при смене языка (переключатель — в Настройках). */
let lastTab: TabId = 'home'

export default function App() {
  const [tab, setTab] = useState<TabId>(lastTab)
  lastTab = tab
  const [direction, setDirection] = useState(1)
  const [wizardOpen, setWizardOpen] = useState(false)

  const changeTab = useCallback(
    (next: TabId) => {
      if (next === tab) return
      setDirection(indexOf(next) > indexOf(tab) ? 1 : -1)
      setTab(next)
      window.scrollTo({ top: 0 })
    },
    [tab],
  )

  const closeWizard = useCallback(() => setWizardOpen(false), [])
  const onCourseCreated = useCallback(() => {
    setWizardOpen(false)
    setDirection(-1)
    setTab('home')
  }, [])

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-dvh bg-white">
        <Sidebar active={tab} onChange={changeTab} />
        {/* На широких экранах место слева занимает сайдбар */}
        <div className="lg:pl-60">
          <Header onNewCourse={() => setWizardOpen(true)} />

          <main className="mx-auto max-w-5xl overflow-x-clip px-5 pb-36 pt-4 md:px-8 md:pt-6 lg:pb-16">
            <AnimatePresence mode="wait" custom={direction} initial={false}>
              <motion.div
                key={tab}
                custom={direction}
                variants={screenVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={spring.soft}
              >
                <motion.div variants={stagger} initial="hidden" animate="show">
                  {tab === 'home' && <HomeScreen onNewCourse={() => setWizardOpen(true)} />}
                  {tab === 'notes' && <NotesScreen />}
                  {tab !== 'home' && tab !== 'notes' && (
                    <div className="mx-auto max-w-lg">
                      {tab === 'review' && <ReviewScreen />}
                      {tab === 'mistakes' && <MistakesScreen />}
                      {tab === 'profile' && <ProfileScreen />}
                      {tab === 'settings' && <SettingsScreen />}
                    </div>
                  )}
                </motion.div>
              </motion.div>
            </AnimatePresence>
          </main>
        </div>

        <TabBar active={tab} onChange={changeTab} />

        <Toaster />

        <AnimatePresence>{wizardOpen && <Wizard onClose={closeWizard} onCreated={onCourseCreated} />}</AnimatePresence>
      </div>
    </MotionConfig>
  )
}
