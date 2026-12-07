import { L } from '../lib/i18n'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronDown, Cloud } from 'lucide-react'
import { splitTitle } from '../lib/courses'
import { spring } from '../lib/motion'
import { useState } from 'react'
import { selectActiveCourse, useAppState } from '../lib/store'
import { playPop } from '../lib/sound'
import { CoursesSheet } from './CourseSheets'

export function Header({ onNewCourse }: { onNewCourse: () => void }) {
  const course = useAppState(selectActiveCourse)
  const [open, setOpen] = useState(false)
  const parts = course ? splitTitle(course.title) : null

  return (
    <header className="sticky top-0 z-30 bg-white" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-5 md:px-8">
        <a
          href="#"
          className="flex shrink-0 items-center gap-2 rounded-2xl lg:invisible"
          aria-label={L('Cloudo — на главную', 'Cloudo — на головну')}
        >
          <motion.span
            className="grid h-9 w-9 place-items-center rounded-2xl bg-cloud-soft"
            whileHover={{ rotate: -8, scale: 1.06 }}
            whileTap={{ scale: 0.92 }}
            transition={spring.bouncy}
          >
            <Cloud className="h-5 w-5 text-cloud-accent" strokeWidth={2.5} fill="currentColor" />
          </motion.span>
          <span className="text-xl font-extrabold tracking-tight text-ink">Cloudo</span>
        </a>

        <motion.button
          type="button"
          layout
          onClick={() => {
            playPop()
            setOpen(true)
          }}
          aria-haspopup="dialog"
          className={`flex min-h-[40px] min-w-0 items-center gap-2 rounded-full border py-1.5 pl-3 pr-2.5 text-sm font-bold ${
            parts ? 'border-cloud-soft bg-cloud-mist text-cloud-deep' : 'border-dashed border-cloud-soft bg-white text-ink-faint'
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
                      <span className="mx-1 text-cloud-accent">•</span>
                      {parts.topic}
                    </>
                  )}
                </>
              ) : (
                L('Пока без курса', 'Поки без курсу')
              )}
            </motion.span>
          </AnimatePresence>
          <ChevronDown className="h-4 w-4 shrink-0 opacity-70" strokeWidth={2.5} />
        </motion.button>
      </div>
      <CoursesSheet open={open} onClose={() => setOpen(false)} onNewCourse={onNewCourse} />
    </header>
  )
}
