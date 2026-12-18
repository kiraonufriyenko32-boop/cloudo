import { L } from '../../lib/i18n'
import { motion } from 'framer-motion'
import { Loader2, NotebookText, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { pendingCount } from '../../lib/aiQueue'
import { splitTitle, type Course } from '../../lib/courses'
import { spring } from '../../lib/motion'
import { playPop } from '../../lib/sound'
import { DeleteCourseSheet } from '../CourseSheets'
import { CheatSheet } from './CheatSheet'

export function PathHeader({ course }: { course: Course }) {
  const { subject, topic } = splitTitle(course.title)
  const total = course.subtopics.length
  const pending = pendingCount(course)
  const engineName = L('ИИ', 'ШІ')
  const [cheatOpen, setCheatOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  return (
    <div className="mb-8">
      {/* Заголовок как у страницы-документа: подпись, крупное название, тихие действия справа */}
      <div className="flex items-end justify-between gap-3 border-b border-line pb-5">
        <div className="min-w-0">
          {topic && <p className="mb-1 text-[13px] font-medium text-ink-muted">{subject}</p>}
          <h1 className="text-[28px] font-semibold leading-[1.15] tracking-tight text-ink [text-wrap:balance] md:text-[34px]">
            {topic ?? subject}
          </h1>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <motion.button
            type="button"
            onClick={() => {
              playPop()
              setCheatOpen(true)
            }}
            whileTap={{ scale: 0.97 }}
            transition={spring.snappy}
            className="inline-flex h-9 items-center gap-2 rounded-md border border-line bg-white px-2 text-[14px] font-medium text-ink hover:bg-slate-100"
          >
            <NotebookText className="h-4 w-4 text-ink-muted" strokeWidth={1.75} />
            <span className="hidden sm:inline">{L('Шпаргалка', 'Шпаргалка')}</span>
            <span className="sr-only sm:hidden">{L('Шпаргалка', 'Шпаргалка')}</span>
          </motion.button>
          <motion.button
            type="button"
            onClick={() => setDeleteOpen(true)}
            whileTap={{ scale: 0.97 }}
            transition={spring.snappy}
            aria-label={L('Удалить набор', 'Видалити набір')}
            title={L('Удалить набор', 'Видалити набір')}
            className="grid h-9 w-9 place-items-center rounded-md text-ink-faint hover:bg-slate-100 hover:text-rose-500"
          >
            <Trash2 className="h-4 w-4" strokeWidth={1.75} />
          </motion.button>
        </div>
      </div>
      <DeleteCourseSheet course={deleteOpen ? course : null} onClose={() => setDeleteOpen(false)} />

      {pending > 0 && (
        <p className="mt-4 flex items-center gap-1.5 text-[13px] font-medium text-ink-muted">
          <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
          {L(
            `${engineName} готовит ${pending === 1 ? 'следующее занятие' : 'ближайшие занятия'}…`,
            `${engineName} готує ${pending === 1 ? 'наступне заняття' : 'найближчі заняття'}…`,
          )}
        </p>
      )}

      <div className="mt-5 flex items-center gap-3">
        <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200">
          <div
            className="h-full rounded-full bg-cloud-accent transition-[width] duration-500 ease-out"
            style={{ width: `${(course.progress / total) * 100}%` }}
          />
        </div>
        <span className="whitespace-nowrap text-[13px] font-medium tabular-nums text-ink-muted">
          {course.progress} {L('из', 'з')} {total}
        </span>
      </div>

      <CheatSheet course={course} open={cheatOpen} onClose={() => setCheatOpen(false)} />
    </div>
  )
}
