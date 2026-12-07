import { AnimatePresence, motion } from 'framer-motion'
import { Check, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { splitTitle, type Course } from '../lib/courses'
import { L } from '../lib/i18n'
import { spring } from '../lib/motion'
import { playPop } from '../lib/sound'
import { actions, selectCourses, useAppState } from '../lib/store'
import { showToast } from '../lib/toast'
import { Button } from './Button'
import { Sheet } from './Sheet'

/** Удалить набор и сообщить об этом. */
function deleteCourse(course: Course) {
  actions.removeCourse(course.id)
  showToast({
    tone: 'success',
    title: L('Набор удалён', 'Набір видалено'),
    text: L(`«${course.title}» больше нет в списке.`, `«${course.title}» більше немає в списку.`),
  })
}

const deleteText = (course: Course) =>
  L(
    `Удалятся маршрут «${course.title}», его монетки и карточки из «Разбора ошибок». Это действие нельзя отменить.`,
    `Видаляться маршрут «${course.title}», його монетки й картки з «Розбору помилок». Цю дію не можна скасувати.`,
  )

/** Подтверждение удаления одного набора. */
export function DeleteCourseSheet({ course, onClose }: { course: Course | null; onClose: () => void }) {
  return (
    <Sheet
      open={course !== null}
      onClose={onClose}
      eyebrow={L('Осторожно', 'Обережно')}
      title={L('Удалить набор?', 'Видалити набір?')}
    >
      {course && (
        <>
          <p className="text-[15px] leading-relaxed text-ink-muted">{deleteText(course)}</p>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <Button variant="soft" onClick={onClose}>
              {L('Отмена', 'Скасувати')}
            </Button>
            <button
              type="button"
              onClick={() => {
                deleteCourse(course)
                onClose()
              }}
              className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-rose-500 px-4 text-[16px] font-extrabold text-white shadow-[0_6px_0_#BE123C] active:translate-y-0.5 active:shadow-[0_3px_0_#BE123C]"
            >
              <Trash2 className="h-5 w-5" strokeWidth={2.5} />
              {L('Удалить', 'Видалити')}
            </button>
          </div>
        </>
      )}
    </Sheet>
  )
}

/** «Мои наборы»: переключение между наборами, удаление и создание нового. */
export function CoursesSheet({ open, onClose, onNewCourse }: { open: boolean; onClose: () => void; onNewCourse: () => void }) {
  const courses = useAppState(selectCourses)
  const activeId = useAppState((s) => s.activeCourseId)
  const [confirmId, setConfirmId] = useState<string | null>(null)

  const close = () => {
    setConfirmId(null)
    onClose()
  }

  return (
    <Sheet open={open} onClose={close} eyebrow={L('Наборы', 'Набори')} title={L('Мои наборы', 'Мої набори')}>
      {courses.length === 0 ? (
        <p className="text-[15px] leading-relaxed text-ink-muted">
          {L('Наборов пока нет — создай первый курс.', 'Наборів поки немає — створи перший курс.')}
        </p>
      ) : (
        <ul className="-mx-1 max-h-[50dvh] space-y-2 overflow-y-auto px-1" aria-label={L('Список наборов', 'Список наборів')}>
          <AnimatePresence initial={false}>
            {courses.map((c) => {
              const { subject, topic } = splitTitle(c.title)
              const active = c.id === activeId
              const confirming = confirmId === c.id
              return (
                <motion.li
                  key={c.id}
                  layout
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: 40, transition: { duration: 0.15 } }}
                  transition={spring.soft}
                  className={`rounded-2xl border-2 ${confirming ? 'border-rose-200 bg-rose-50/60' : active ? 'border-cloud-accent bg-cloud-mist' : 'border-cloud-soft bg-white'}`}
                >
                  {confirming ? (
                    <div className="p-3">
                      <p className="text-[14px] font-bold leading-snug text-rose-600">{deleteText(c)}</p>
                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmId(null)}
                          className="min-h-[44px] flex-1 rounded-xl bg-white px-3 text-[14px] font-extrabold text-ink-muted"
                        >
                          {L('Отмена', 'Скасувати')}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            deleteCourse(c)
                            setConfirmId(null)
                          }}
                          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-rose-500 px-3 text-[14px] font-extrabold text-white"
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={2.6} />
                          {L('Удалить', 'Видалити')}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 p-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          playPop()
                          actions.setActiveCourse(c.id)
                          close()
                        }}
                        aria-current={active ? 'true' : undefined}
                        className="flex min-h-[48px] min-w-0 flex-1 items-center gap-3 rounded-xl px-2.5 text-left"
                      >
                        <span
                          className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${active ? 'bg-cloud-accent text-white' : 'bg-cloud-soft text-transparent'}`}
                        >
                          <Check className="h-4 w-4" strokeWidth={3} />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[15px] font-extrabold text-ink">{topic ?? subject}</span>
                          <span className="block truncate text-[12px] font-semibold text-ink-faint">
                            {topic ? `${subject} · ` : ''}
                            {c.progress} {L('из', 'з')} {c.subtopics.length}
                          </span>
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmId(c.id)}
                        aria-label={L(`Удалить набор ${c.title}`, `Видалити набір ${c.title}`)}
                        className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-ink-faint hover:bg-rose-50 hover:text-rose-500"
                      >
                        <Trash2 className="h-5 w-5" strokeWidth={2.3} />
                      </button>
                    </div>
                  )}
                </motion.li>
              )
            })}
          </AnimatePresence>
        </ul>
      )}
      <Button
        className="mt-4 w-full"
        onClick={() => {
          close()
          onNewCourse()
        }}
      >
        <Plus className="h-5 w-5" strokeWidth={3} />
        {L('Новый курс', 'Новий курс')}
      </Button>
    </Sheet>
  )
}
