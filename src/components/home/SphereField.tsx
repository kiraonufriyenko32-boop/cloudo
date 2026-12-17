import { L } from '../../lib/i18n'
import { motion } from 'framer-motion'
import { Plus } from 'lucide-react'
import { memo } from 'react'
import { splitTitle, type Course } from '../../lib/courses'
import { spring } from '../../lib/motion'
import { playPop } from '../../lib/sound'

interface SphereFieldProps {
  courses: Course[]
  activeId: string | null
  onSelect: (id: string) => void
  onNew: () => void
}

/**
 * Панель выбора курсов над тропинкой: горизонтальная лента левитирующих сфер на всех экранах
 * (левая часть экрана на ПК принадлежит только навигации).
 */
export function SphereField({ courses, activeId, onSelect, onNew }: SphereFieldProps) {
  return (
    <aside aria-labelledby="spheres-title" className="rounded-lg md:border md:border-line md:bg-white md:px-5 md:pt-4">
      <div className="mb-1 flex items-baseline justify-between">
        <h2 id="spheres-title" className="text-lg font-semibold text-ink">
          {L('Мои курсы', 'Мої курси')}
        </h2>
        <span className="text-[13px] font-medium text-ink-faint">{courses.length}</span>
      </div>

      <ul className="no-scrollbar -mx-5 flex snap-x gap-2 overflow-x-auto px-5 pb-3 pt-4 md:mx-0 md:px-0">
        <li className="shrink-0 snap-start">
          <NewSphere onClick={onNew} />
        </li>
        {courses.map((course, i) => (
          <li key={course.id} className="shrink-0 snap-start">
            <Sphere course={course} index={i} active={course.id === activeId} onSelect={onSelect} />
          </li>
        ))}
      </ul>
    </aside>
  )
}

interface SphereProps {
  course: Course
  index: number
  active: boolean
  onSelect: (id: string) => void
}

const ACTIVE_BG = '#26364A'
const IDLE_BG = '#ECEAE5'

const Sphere = memo(function Sphere({ course, active, onSelect }: SphereProps) {
  const { subject, topic } = splitTitle(course.title)
  const total = course.subtopics.length

  return (
    <motion.button
      type="button"
      onClick={() => {
        if (!active) playPop()
        onSelect(course.id)
      }}
      aria-pressed={active}
      aria-label={L(
        `${course.title}, пройдено ${course.progress} из ${total}`,
        `${course.title}, пройдено ${course.progress} з ${total}`,
      )}
      whileHover={{ scale: 1.05 }}
      whileTap={{ scale: 0.94 }}
      transition={spring.bouncy}
      className="group flex w-[96px] flex-col items-center gap-4 rounded-xl p-1"
    >
      <span className="relative block">
        {active && (
          <motion.span
            layoutId="sphere-ring"
            className="hidden"
            transition={spring.bouncy}
          />
        )}
        <span
          className="relative grid h-16 w-16 place-items-center rounded-full transition-[box-shadow,opacity] duration-300"
          style={{
            background: active ? ACTIVE_BG : IDLE_BG,
            boxShadow: active
              ? '0 0 0 4px #ECEAE5' : '0 0 0 1px #E9E8E4',
          }}
        >
                    <span className={`relative text-[13px] font-semibold tabular-nums ${active ? 'text-white' : 'text-cloud-deep/80'}`}>
            {course.progress}/{total}
          </span>
        </span>
      </span>
      <span className="w-full text-center leading-tight">
        <span className={`block truncate text-[13px] font-semibold ${active ? 'text-cloud-deep' : 'text-ink'}`}>{subject}</span>
        {topic && <span className="block truncate text-[12px] font-semibold text-ink-muted">{topic}</span>}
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
      className="flex w-[76px] flex-col items-center gap-4 rounded-xl p-1"
      aria-label={L('Новый курс', 'Новий курс')}
    >
      <span className="grid h-16 w-16 place-items-center rounded-full border border-dashed border-slate-300 bg-white text-cloud-accent">
        <Plus className="h-6 w-6" strokeWidth={2} />
      </span>
      <span className="text-[13px] font-semibold text-cloud-deep">{L('Новый', 'Новий')}</span>
    </motion.button>
  )
}
