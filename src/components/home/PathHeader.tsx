import { L } from '../../lib/i18n'
import { motion } from 'framer-motion'
import { CalendarDays, FileText, Loader2, NotebookText, Target, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { pendingCount } from '../../lib/aiQueue'
import { checkTypeLabel, splitTitle, type Course } from '../../lib/courses'
import { daysFromToday, formatLong, formatRelative } from '../../lib/dates'
import { spring } from '../../lib/motion'
import { playPop } from '../../lib/sound'
import { DeleteCourseSheet } from '../CourseSheets'
import { CheatSheet } from './CheatSheet'

export function PathHeader({ course }: { course: Course }) {
  const { subject, topic } = splitTitle(course.title)
  const total = course.subtopics.length
  const pending = pendingCount(course)
  const engineName = L('ИИ', 'ШІ')
  const days = daysFromToday(course.examDate)
  const soon = days <= 2
  const [cheatOpen, setCheatOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  return (
    <div className="mb-8">
      {/* Заголовок как у страницы-документа: подпись, крупное название, тихие действия справа */}
      <div className="flex items-end justify-between gap-3 border-b border-line pb-5">
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-ink-muted">{topic ? subject : checkTypeLabel(course.checkType)}</p>
          <h1 className="mt-1 text-[28px] font-semibold leading-[1.15] tracking-tight text-ink [text-wrap:balance] md:text-[34px]">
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

      <div className="mt-4 flex flex-wrap gap-2 text-[13px] font-medium">
        <span
          className={`inline-flex min-h-[26px] items-center gap-1.5 whitespace-nowrap rounded px-2 ${
            soon ? 'bg-rose-50 text-rose-600' : 'bg-cloud-soft text-cloud-deep'
          }`}
        >
          <CalendarDays className="h-3.5 w-3.5" strokeWidth={1.75} />
          {formatLong(course.examDate)} · {formatRelative(course.examDate)}
        </span>
        <span className="inline-flex min-h-[26px] items-center whitespace-nowrap rounded bg-slate-100 px-2 text-ink-muted">
          {checkTypeLabel(course.checkType)}
        </span>
        <span className="inline-flex min-h-[26px] items-center gap-1.5 whitespace-nowrap rounded bg-slate-100 px-2 text-ink-muted">
          <Target className="h-3.5 w-3.5" strokeWidth={1.75} />
          {L('Цель', 'Мета')} {course.targetGrade}
        </span>
        {course.fromNotes && (
          <span className="inline-flex min-h-[26px] items-center gap-1.5 whitespace-nowrap rounded bg-slate-100 px-2 text-ink-muted">
            <FileText className="h-3.5 w-3.5" strokeWidth={1.75} />
            {course.materials?.length
              ? L(`По твоим материалам · ${course.materials.length}`, `За твоїми матеріалами · ${course.materials.length}`)
              : L('По твоему конспекту', 'За твоїм конспектом')}
          </span>
        )}
        {pending > 0 && (
          <span className="inline-flex min-h-[26px] items-center gap-1.5 whitespace-nowrap rounded bg-slate-100 px-2 text-ink-muted">
            <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
            {L(
              `${engineName} дописывает уроки · ${total - pending} из ${total}`,
              `${engineName} дописує уроки · ${total - pending} з ${total}`,
            )}
          </span>
        )}
      </div>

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
