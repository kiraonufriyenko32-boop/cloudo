import { motion } from 'framer-motion'
import { CalendarDays, FileText, NotebookText, Target } from 'lucide-react'
import { useState } from 'react'
import { checkTypeLabel, splitTitle, type Course } from '../../lib/courses'
import { daysFromToday, formatLong, formatRelative } from '../../lib/dates'
import { spring } from '../../lib/motion'
import { playPop } from '../../lib/sound'
import { CheatSheet } from './CheatSheet'

export function PathHeader({ course }: { course: Course }) {
  const { subject, topic } = splitTitle(course.title)
  const total = course.subtopics.length
  const days = daysFromToday(course.examDate)
  const soon = days <= 2
  const [cheatOpen, setCheatOpen] = useState(false)

  return (
    <div className="mb-8">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="mb-1 text-[15px] font-extrabold text-cloud-accent">{topic ? subject : checkTypeLabel(course.checkType)}</p>
          <h1 className="text-[30px] font-extrabold leading-[1.1] tracking-tight text-ink [text-wrap:balance] md:text-[40px]">
            {topic ?? subject}
          </h1>
        </div>
        <motion.button
          type="button"
          onClick={() => {
            playPop()
            setCheatOpen(true)
          }}
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.95 }}
          transition={spring.bouncy}
          className="mt-1 inline-flex h-11 shrink-0 items-center gap-2 rounded-2xl border-2 border-cloud-soft bg-white px-3.5 text-[14px] font-extrabold text-cloud-deep hover:border-cloud-accent/50 hover:bg-cloud-mist"
        >
          <NotebookText className="h-5 w-5" strokeWidth={2.3} />
          Шпаргалка
        </motion.button>
      </div>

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
          Цель {course.targetGrade}
        </span>
        {course.fromNotes && (
          <span className="inline-flex min-h-[32px] items-center gap-1.5 whitespace-nowrap rounded-full bg-amber-50 px-3 text-amber-700">
            <FileText className="h-4 w-4" strokeWidth={2.4} />
            {course.materials?.length
              ? `По твоим материалам · ${course.materials.length}`
              : 'По твоему конспекту'}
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
          {course.progress} из {total}
        </span>
      </div>

      <CheatSheet course={course} open={cheatOpen} onClose={() => setCheatOpen(false)} />
    </div>
  )
}
