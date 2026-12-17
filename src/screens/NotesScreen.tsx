import { motion } from 'framer-motion'
import { FileText, NotebookPen, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../components/Button'
import { EmptyState } from '../components/EmptyState'
import { ScreenTitle } from '../components/ScreenTitle'
import type { Course } from '../lib/courses'
import { L } from '../lib/i18n'
import { rise } from '../lib/motion'
import { actions, selectActiveCourse, selectNotes, useAppState } from '../lib/store'

/** Конспект курса из объяснений уже готовых занятий — заготовка, которую можно править. */
function summaryOf(course: Course): string {
  return course.subtopics
    .filter((s) => s.content)
    .map((s) =>
      [`# ${s.title}`, ...s.content!.steps.map((st) => `${st.title}\n${st.tutor}${st.tip ? `\n→ ${st.tip}` : ''}`)].join('\n\n'),
    )
    .join('\n\n\n')
}

/** Свои заметки: список страниц слева, редактор справа. Сохраняется сразу при вводе. */
export function NotesScreen() {
  const notes = useAppState(selectNotes)
  const course = useAppState(selectActiveCourse)
  const [openId, setOpenId] = useState<string | null>(null)
  const open = notes.find((n) => n.id === openId) ?? notes[0] ?? null
  const hasLessons = Boolean(course?.subtopics.some((s) => s.content))

  const create = () => setOpenId(actions.addNote(''))
  const fromCourse = () => course && setOpenId(actions.addNote(course.title, summaryOf(course)))

  const buttons = (
    <div className="flex flex-wrap gap-2">
      <Button onClick={create}>
        <Plus className="h-4 w-4" strokeWidth={1.75} />
        {L('Новая заметка', 'Нова нотатка')}
      </Button>
      {hasLessons && (
        <Button variant="soft" onClick={fromCourse}>
          <FileText className="h-4 w-4" strokeWidth={1.75} />
          {L('Конспект из курса', 'Конспект із курсу')}
        </Button>
      )}
    </div>
  )

  return (
    <>
      <ScreenTitle eyebrow={L('Свои конспекты', 'Свої конспекти')} title={L('Заметки', 'Нотатки')} />

      {notes.length === 0 ? (
        <EmptyState
          icon={NotebookPen}
          title={L('Заметок пока нет', 'Нотаток поки немає')}
          description={L(
            'Запиши своими словами то, что важно запомнить, или собери конспект из объяснений курса и дополни его.',
            'Запиши своїми словами те, що важливо запам’ятати, або збери конспект із пояснень курсу й доповни його.',
          )}
          action={buttons}
        />
      ) : (
        <motion.div variants={rise} className="grid gap-6 md:grid-cols-[220px_minmax(0,1fr)]">
          <div>
            {buttons}
            <ul className="mt-4 space-y-0.5" aria-label={L('Список заметок', 'Список нотаток')}>
              {notes.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => setOpenId(n.id)}
                    aria-current={open?.id === n.id ? 'true' : undefined}
                    className={`block w-full truncate rounded-md px-2.5 py-1.5 text-left text-[14px] ${
                      open?.id === n.id ? 'bg-slate-200/80 font-medium text-ink' : 'text-ink-muted hover:bg-slate-100'
                    }`}
                  >
                    {n.title.trim() || L('Без названия', 'Без назви')}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {open && (
            <div className="min-w-0" key={open.id}>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                <input
                  value={open.title}
                  onChange={(e) => actions.updateNote(open.id, { title: e.target.value })}
                  placeholder={L('Без названия', 'Без назви')}
                  aria-label={L('Название заметки', 'Назва нотатки')}
                  className="min-w-0 bg-transparent text-[26px] font-semibold tracking-tight text-ink outline-hidden placeholder:text-ink-faint"
                />
                <button
                  type="button"
                  onClick={() => {
                    actions.removeNote(open.id)
                    setOpenId(null)
                  }}
                  aria-label={L('Удалить заметку', 'Видалити нотатку')}
                  title={L('Удалить заметку', 'Видалити нотатку')}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-md text-ink-faint hover:bg-slate-100 hover:text-rose-500"
                >
                  <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>
              <textarea
                value={open.body}
                onChange={(e) => actions.updateNote(open.id, { body: e.target.value })}
                placeholder={L('Пиши здесь…', 'Пиши тут…')}
                aria-label={L('Текст заметки', 'Текст нотатки')}
                className="mt-3 block min-h-[55vh] w-full resize-y bg-transparent text-[15px] leading-relaxed text-ink outline-hidden placeholder:text-ink-faint"
              />
            </div>
          )}
        </motion.div>
      )}
    </>
  )
}
