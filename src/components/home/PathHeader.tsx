import { ENGINE_NAME } from '../../lib/ai'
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
  const engineName = course.generatedBy ? ENGINE_NAME[course.generatedBy] : ''
  const days = daysFromToday(course.examDate)
  const soon = days <= 2
  const [cheatOpen, setCheatOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  return (
    <div className="mb-8">
      {/* Объёмный баннер раздела: сочный голубой с тёмной «фаской» снизу */}
      <div className="relative overflow-hidden rounded-3xl border-b-[6px] border-cloud-deep bg-cloud-accent px-5 py-4 text-white md:px-6 md:py-5">
        <span className="pointer-events-none absolute -right-6 -top-10 h-32 w-32 rounded-full bg-white/15" aria-hidden />
        <span className="pointer-events-none absolute -bottom-12 right-24 h-24 w-24 rounded-full bg-white/10" aria-hidden />
        <div className="relative flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[13px] font-extrabold uppercase tracking-wide text-sky-100">
              {topic ? subject : checkTypeLabel(course.checkType)}
            </p>
            <h1 className="mt-0.5 text-[26px] font-extrabold leading-[1.1] tracking-tight [text-wrap:balance] md:text-[32px]">
              {topic ?? subject}
            </h1>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <motion.button
              type="button"
              onClick={() => {
                playPop()
                setCheatOpen(true)
              }}
              whileTap={{ y: 2 }}
              transition={spring.snappy}
              className="inline-flex h-12 items-center gap-2 rounded-2xl border-2 border-b-[5px] border-sky-200 bg-white px-3.5 text-[14px] font-extrabold uppercase tracking-wide text-cloud-deep hover:bg-cloud-mist active:border-b-2"
            >
              <NotebookText className="h-5 w-5" strokeWidth={2.4} />
              <span className="hidden sm:inline">{L('Шпаргалка', 'Шпаргалка')}</span>
              <span className="sr-only sm:hidden">{L('Шпаргалка', 'Шпаргалка')}</span>
            </motion.button>
            <motion.button
              type="button"
              onClick={() => setDeleteOpen(true)}
              whileTap={{ y: 2 }}
              transition={spring.snappy}
              aria-label={L('Удалить набор', 'Видалити набір')}
              title={L('Удалить набор', 'Видалити набір')}
              className="grid h-12 w-12 place-items-center rounded-2xl border-2 border-b-[5px] border-white/30 bg-white/15 text-white hover:bg-white/25 active:border-b-2"
            >
              <Trash2 className="h-5 w-5" strokeWidth={2.4} />
            </motion.button>
          </div>
        </div>
      </div>
      <DeleteCourseSheet course={deleteOpen ? course : null} onClose={() => setDeleteOpen(false)} />

      <div className="mt-4 flex flex-wrap gap-2 text-[13px] font-bold">
        <span
          className={`inline-flex min-h-[32px] items-center gap-1.5 whitespace-nowrap rounded-full px-3 ${
            soon ? 'bg-cloud-accent text-white' : 'bg-cloud-mist text-cloud-deep'
          }`}
        >
          <CalendarDays className="h-4 w-4" strokeWidth={2.4} />
          {formatLong(course.examDate)} · {formatRelative(course.examDate)}
        </span>
        <span className="inline-flex min-h-[32px] items-center whitespace-nowrap rounded-full bg-cloud-mist px-3 text-cloud-deep">
          {checkTypeLabel(course.checkType)}
        </span>
        <span className="inline-flex min-h-[32px] items-center gap-1.5 whitespace-nowrap rounded-full bg-cloud-mist px-3 text-cloud-deep">
          <Target className="h-4 w-4" strokeWidth={2.4} />
          {L('Цель', 'Мета')} {course.targetGrade}
        </span>
        {course.fromNotes && (
          <span className="inline-flex min-h-[32px] items-center gap-1.5 whitespace-nowrap rounded-full bg-amber-50 px-3 text-amber-700">
            <FileText className="h-4 w-4" strokeWidth={2.4} />
            {course.materials?.length
              ? L(`По твоим материалам · ${course.materials.length}`, `За твоїми матеріалами · ${course.materials.length}`)
              : L('По твоему конспекту', 'За твоїм конспектом')}
          </span>
        )}
        {pending > 0 && (
          <span className="inline-flex min-h-[32px] items-center gap-1.5 whitespace-nowrap rounded-full bg-violet-50 px-3 text-violet-700">
            <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2.4} />
            {L(
              `${engineName} дописывает уроки · ${total - pending} из ${total}`,
              `${engineName} дописує уроки · ${total - pending} з ${total}`,
            )}
          </span>
        )}
      </div>

      <div className="mt-5 flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-cloud-soft">
          <div
            className="h-full rounded-full bg-cloud-accent transition-[width] duration-500 ease-out"
            style={{ width: `${(course.progress / total) * 100}%` }}
          />
        </div>
        <span className="whitespace-nowrap text-[13px] font-extrabold tabular-nums text-ink-muted">
          {course.progress} {L('из', 'з')} {total}
        </span>
      </div>

      <CheatSheet course={course} open={cheatOpen} onClose={() => setCheatOpen(false)} />
    </div>
  )
}
