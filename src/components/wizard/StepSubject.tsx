import { AnimatePresence, motion } from 'framer-motion'
import { ChevronDown, FileText } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { NOTES_MAX_CHARS, NOTES_MIN_CHARS, notesUsable } from '../../lib/content/fromNotes'
import { SUBJECT_CHIPS, splitTitle } from '../../lib/courses'
import { spring } from '../../lib/motion'
import { StepHeading } from './StepHeading'

interface StepSubjectProps {
  value: string
  onChange: (value: string) => void
  notes: string
  onNotesChange: (value: string) => void
  onSubmit: () => void
}

export const TITLE_MAX = 80

export function StepSubject({ value, onChange, notes, onNotesChange, onSubmit }: StepSubjectProps) {
  const [notesOpen, setNotesOpen] = useState(notes.length > 0)
  const notesId = useId()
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

      <div className="mt-7 rounded-3xl border-2 border-cloud-soft bg-white">
        <button
          type="button"
          onClick={() => setNotesOpen((o) => !o)}
          aria-expanded={notesOpen}
          aria-controls={notesId}
          className="flex min-h-[60px] w-full items-center gap-3 px-4 text-left"
        >
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-cloud-mist">
            <FileText className="h-5 w-5 text-cloud-deep" strokeWidth={2.3} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-extrabold text-ink">Вставить свой текст / конспект параграфа</span>
            <span className="block text-[13px] font-semibold text-ink-faint">
              {notes.trim() ? `${notes.trim().length.toLocaleString('ru-RU')} симв. · курс будет строго по нему` : 'Необязательно'}
            </span>
          </span>
          <motion.span animate={{ rotate: notesOpen ? 180 : 0 }} transition={spring.snappy}>
            <ChevronDown className="h-5 w-5 text-ink-faint" strokeWidth={2.6} />
          </motion.span>
        </button>
        <AnimatePresence initial={false}>
          {notesOpen && (
            <motion.div
              id={notesId}
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={spring.soft}
              className="overflow-hidden"
            >
              <div className="px-4 pb-4">
                <label htmlFor={`${notesId}-text`} className="sr-only">
                  Текст конспекта
                </label>
                <textarea
                  id={`${notesId}-text`}
                  value={notes}
                  onChange={(e) => onNotesChange(e.target.value.slice(0, NOTES_MAX_CHARS))}
                  rows={7}
                  placeholder={'Вставь параграф из учебника или свой конспект.\nЗаголовки разделов на отдельных строках помогут разбить тему на подтемы.'}
                  className="w-full resize-y rounded-2xl border-2 border-cloud-soft bg-cloud-mist/40 p-3.5 text-[15px] leading-relaxed text-ink placeholder:text-ink-faint/80 focus:border-cloud-accent focus:bg-white focus:outline-none focus-visible:ring-0"
                />
                <div className="mt-1.5 flex items-center justify-between gap-3 text-[12px] font-semibold">
                  <span className={notes.trim() && !notesUsable(notes) ? 'text-amber-600' : 'text-ink-faint'}>
                    {notes.trim() && !notesUsable(notes)
                      ? `Нужно хотя бы ${NOTES_MIN_CHARS} символов и несколько предложений`
                      : 'Подтемы, доска, тест и карточки — строго по этому тексту'}
                  </span>
                  <span className="shrink-0 tabular-nums text-ink-faint">
                    {notes.length.toLocaleString('ru-RU')} / {NOTES_MAX_CHARS.toLocaleString('ru-RU')}
                  </span>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
