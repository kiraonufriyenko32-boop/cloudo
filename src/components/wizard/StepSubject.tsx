import { motion } from 'framer-motion'
import { useEffect, useRef } from 'react'
import { SUBJECT_CHIPS, splitTitle } from '../../lib/courses'
import { spring } from '../../lib/motion'
import { StepHeading } from './StepHeading'

interface StepSubjectProps {
  value: string
  onChange: (value: string) => void
  onSubmit: () => void
}

export const TITLE_MAX = 80

export function StepSubject({ value, onChange, onSubmit }: StepSubjectProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const { subject } = splitTitle(value)

  // На компьютере сразу ставим курсор в поле; на телефоне не выдёргиваем клавиатуру без спроса.
  useEffect(() => {
    if (window.matchMedia('(pointer: fine)').matches) inputRef.current?.focus()
  }, [])

  const pickChip = (chip: string) => {
    const { topic } = splitTitle(value)
    const next = topic ? `${chip}: ${topic}` : chip
    onChange(next)
    const input = inputRef.current
    if (input && window.matchMedia('(pointer: fine)').matches) {
      input.focus()
      requestAnimationFrame(() => input.setSelectionRange(next.length, next.length))
    }
  }

  return (
    <div>
      <StepHeading
        title="Какой предмет изучаем?"
        subtitle="Можно уточнить тему через двоеточие — так маршрут получится точнее."
      />

      <form
        onSubmit={(e) => {
          e.preventDefault()
          onSubmit()
        }}
      >
        <label htmlFor="course-title" className="sr-only">
          Предмет и тема
        </label>
        <input
          ref={inputRef}
          id="course-title"
          type="text"
          value={value}
          maxLength={TITLE_MAX}
          autoComplete="off"
          enterKeyHint="next"
          placeholder="Биология: Строение клетки"
          onChange={(e) => onChange(e.target.value)}
          className="h-14 w-full rounded-2xl border-2 border-cloud-soft bg-white px-5 text-lg font-bold text-ink placeholder:font-semibold placeholder:text-ink-faint/70 transition-colors focus:border-cloud-accent focus:outline-none focus-visible:ring-0"
        />
      </form>

      <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Быстрый выбор предмета">
        {SUBJECT_CHIPS.map((chip) => {
          const selected = subject.toLowerCase() === chip.toLowerCase()
          return (
            <motion.button
              key={chip}
              type="button"
              onClick={() => pickChip(chip)}
              aria-pressed={selected}
              whileTap={{ scale: 0.94 }}
              transition={spring.snappy}
              className={`min-h-[44px] rounded-full border-2 px-4 text-[15px] font-bold transition-colors duration-200 ${
                selected
                  ? 'border-cloud-accent bg-cloud-soft text-cloud-deep'
                  : 'border-cloud-soft bg-white text-ink-muted hover:border-cloud-accent/50 hover:text-cloud-deep'
              }`}
            >
              {chip}
            </motion.button>
          )
        })}
      </div>

    </div>
  )
}
