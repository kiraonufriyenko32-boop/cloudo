import { L } from '../lib/i18n'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronDown, Cloud } from 'lucide-react'
import { splitTitle } from '../lib/courses'
import { spring } from '../lib/motion'
import { useState } from 'react'
import { selectActiveCourse, useAppState } from '../lib/store'
import { playPop } from '../lib/sound'
import { CoursesSheet } from './CourseSheets'
import { StatBar } from './StatBar'

export function Header({ onNewCourse }: { onNewCourse: () => void }) {
  const course = useAppState(selectActiveCourse)
  const [open, setOpen] = useState(false)
  const parts = course ? splitTitle(course.title) : null

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur-md" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-5 md:px-8">
        <a
          href="#"
          className="flex shrink-0 items-center gap-2 rounded-lg lg:invisible"
          aria-label={L('Cloudo — на главную', 'Cloudo — на головну')}
        >
          <motion.span
            className="grid h-7 w-7 place-items-center rounded-md bg-brand"
            whileTap={{ scale: 0.94 }}
            transition={spring.bouncy}
          >
            <Cloud className="h-4 w-4 text-white" strokeWidth={2} fill="currentColor" />
          </motion.span>
          <span className="hidden text-[16px] font-semibold tracking-tight text-brand sm:inline">Cloudo</span>
        </a>

        <StatBar className="shrink-0 gap-3 lg:hidden" />

        <motion.button
          type="button"
          layout
          onClick={() => {
            playPop()
            setOpen(true)
          }}
          aria-haspopup="dialog"
          className={`flex min-h-[34px] min-w-0 items-center gap-2 rounded-md py-1 pl-2.5 pr-2 text-[14px] font-medium hover:bg-slate-100 ${
            parts ? 'text-ink' : 'text-ink-faint'
          }`}
          whileTap={{ scale: 0.96 }}
          transition={spring.snappy}
          aria-label={
            parts
              ? L(`Текущий набор: ${course!.title}`, `Поточний набір: ${course!.title}`)
              : L('Курс ещё не выбран', 'Курс ще не вибрано')
          }
        >
          <span className={`h-2 w-2 shrink-0 rounded-full ${parts ? 'bg-cloud-accent' : 'bg-ink-faint/50'}`} aria-hidden />
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={course?.id ?? 'none'}
              className="truncate"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={spring.snappy}
            >
              {parts ? (
                <>
                  {parts.subject}
                  {parts.topic && (
                    <>
                      <span className="mx-1.5 text-ink-faint">/</span>
                      {parts.topic}
                    </>
                  )}
                </>
              ) : (
                L('Пока без курса', 'Поки без курсу')
              )}
            </motion.span>
          </AnimatePresence>
          <ChevronDown className="h-4 w-4 shrink-0 opacity-70" strokeWidth={1.75} />
        </motion.button>
      </div>
      <CoursesSheet open={open} onClose={() => setOpen(false)} onNewCourse={onNewCourse} />
    </header>
  )
}
