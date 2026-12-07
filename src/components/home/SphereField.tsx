import { L } from '../../lib/i18n'
import { motion } from 'framer-motion'
import { Plus } from 'lucide-react'
import { memo, type CSSProperties } from 'react'
import { splitTitle, type Course } from '../../lib/courses'
import { spring } from '../../lib/motion'
import { playPop } from '../../lib/sound'
import { Button } from '../Button'

interface SphereFieldProps {
  courses: Course[]
  activeId: string | null
  onSelect: (id: string) => void
  onNew: () => void
}

/**
 * Зона наборов. Телефон: горизонтальная лента сфер. iPad/компьютер: «облако» сфер в левой колонке.
 */
export function SphereField({ courses, activeId, onSelect, onNew }: SphereFieldProps) {
  return (
    <aside
      aria-labelledby="spheres-title"
      className="md:rounded-3xl md:bg-cloud-mist/70 md:p-6"
    >
      <div className="mb-1 flex items-baseline justify-between">
        <h2 id="spheres-title" className="text-lg font-extrabold text-ink">
          {L('Мои курсы', 'Мої курси')}
        </h2>
        <span className="text-[13px] font-bold text-ink-faint">{courses.length}</span>
      </div>

      <ul className="no-scrollbar -mx-5 flex snap-x gap-2 overflow-x-auto px-5 pb-3 pt-4 md:mx-0 md:grid md:grid-cols-2 md:gap-x-2 md:gap-y-1 md:overflow-visible md:px-0 md:pb-8">
        <li className="shrink-0 snap-start md:hidden">
          <NewSphere onClick={onNew} />
        </li>
        {courses.map((course, i) => (
          <li key={course.id} className={`shrink-0 snap-start ${i % 2 === 1 ? 'md:mt-12' : ''}`}>
            <Sphere course={course} index={i} active={course.id === activeId} onSelect={onSelect} />
          </li>
        ))}
      </ul>

      <Button onClick={onNew} className="mt-2 hidden w-full md:flex">
        <Plus className="h-5 w-5" strokeWidth={3} />
        {L('Новый курс', 'Новий курс')}
      </Button>
    </aside>
  )
}

interface SphereProps {
  course: Course
  index: number
  active: boolean
  onSelect: (id: string) => void
}

const ACTIVE_BG =
  'radial-gradient(circle at 32% 26%, #F0F9FF 0%, #7DD3FC 24%, #38BDF8 58%, #0284C7 100%)'
const IDLE_BG =
  'radial-gradient(circle at 32% 26%, #FFFFFF 0%, #E0F2FE 38%, #BAE6FD 76%, #7DD3FC 100%)'

const Sphere = memo(function Sphere({ course, index, active, onSelect }: SphereProps) {
  const { subject, topic } = splitTitle(course.title)
  const total = course.subtopics.length
  const floatStyle = {
    '--float-dur': `${4.2 + (index % 3) * 0.7}s`,
    '--float-delay': `${-index * 1.1}s`,
  } as CSSProperties

  return (
    <motion.button
      type="button"
      onClick={() => {
        if (!active) playPop()
        onSelect(course.id)
      }}
      aria-pressed={active}
      aria-label={L(`${course.title}, пройдено ${course.progress} из ${total}`, `${course.title}, пройдено ${course.progress} з ${total}`)}
      whileHover={{ scale: 1.05 }}
      whileTap={{ scale: 0.94 }}
      transition={spring.bouncy}
      className="group flex w-[92px] flex-col items-center gap-2 rounded-3xl p-1 md:w-full"
    >
      <span className="anim-float relative block" style={floatStyle}>
        {active && (
          <motion.span
            layoutId="sphere-ring"
            className="absolute -inset-1.5 rounded-full border-[3px] border-cloud-accent/40"
            transition={spring.bouncy}
          />
        )}
        <span
          className="relative grid h-16 w-16 place-items-center rounded-full transition-[box-shadow,opacity] duration-300 md:h-[88px] md:w-[88px]"
          style={{
            background: active ? ACTIVE_BG : IDLE_BG,
            boxShadow: active
              ? '0 16px 30px -10px rgba(56,189,248,0.75), inset 0 -6px 12px rgba(2,132,199,0.35)'
              : '0 12px 24px -14px rgba(2,132,199,0.45), inset 0 -5px 10px rgba(56,189,248,0.25)',
          }}
        >
          <span
            className="absolute left-[22%] top-[14%] h-[22%] w-[32%] -rotate-[24deg] rounded-full bg-white/70"
            aria-hidden
          />
          <span
            className={`relative text-[13px] font-extrabold tabular-nums md:text-[15px] ${
              active ? 'text-white' : 'text-cloud-deep/80'
            }`}
          >
            {course.progress}/{total}
          </span>
        </span>
      </span>
      <span className="w-full text-center leading-tight">
        <span
          className={`block truncate text-[13px] font-extrabold md:text-[15px] ${active ? 'text-cloud-deep' : 'text-ink'}`}
        >
          {subject}
        </span>
        {topic && <span className="block truncate text-[12px] font-semibold text-ink-muted md:text-[13px]">{topic}</span>}
      </span>
    </motion.button>
  )
})

function NewSphere({ onClick }: { onClick: () => void }) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileTap={{ scale: 0.94 }}
      transition={spring.bouncy}
      className="flex w-[76px] flex-col items-center gap-2 rounded-3xl p-1"
      aria-label={L('Новый курс', 'Новий курс')}
    >
      <span className="grid h-16 w-16 place-items-center rounded-full border-2 border-dashed border-cloud-accent/50 bg-white text-cloud-accent">
        <Plus className="h-6 w-6" strokeWidth={3} />
      </span>
      <span className="text-[13px] font-extrabold text-cloud-deep">{L('Новый', 'Новий')}</span>
    </motion.button>
  )
}
