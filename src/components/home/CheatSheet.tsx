import { L } from '../../lib/i18n'
import { AnimatePresence, motion } from 'framer-motion'
import { CircleCheck, Clock, Lock, NotebookText, Play, X } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { getSubtopicContent } from '../../lib/content'
import { clip, firstSentence } from '../../lib/content/text'
import { nextIndex, type Course } from '../../lib/courses'
import { spring } from '../../lib/motion'
import { matchPictures } from '../../lib/content/pictures'
import { usePictureUrl } from '../../lib/pictureStore'

interface CheatSheetProps {
  course: Course
  open: boolean
  onClose: () => void
}

/**
 * «Шпаргалка курса»: структурированный конспект всех открытых подтем — тезисы и мини-схемы с доски.
 * Открытые подтемы — пройденные и текущая.
 */
export function CheatSheet({ course, open, onClose }: CheatSheetProps) {
  return createPortal(
    <AnimatePresence>{open && <Sheet key="cheat" course={course} onClose={onClose} />}</AnimatePresence>,
    document.body,
  )
}

function Sheet({ course, onClose }: { course: Course; onClose: () => void }) {
  // Открыты пройденные занятия и следующее по плану.
  const next = nextIndex(course)
  const isOpen = (i: number) => Boolean(course.subtopics[i].done) || i === next

  const sections = useMemo(
    () =>
      course.subtopics.flatMap((s, i) => {
        if (!isOpen(i)) return []
        const content = getSubtopicContent(course, i)
        // Картинка из презентации — первая, что стоит на слайдах занятия.
        const picture = matchPictures(content.steps, course.pictures ?? [], !course.generatedBy || !s.content).find(Boolean)
        const theses = content.steps.map((st) => ({ title: st.title, text: clip(firstSentence(st.tutor), 230) }))
        const remember = [...new Set(content.steps.flatMap((st) => st.tutorNotes))].slice(0, 3)
        return {
          id: s.id,
          title: s.title,
          index: i,
          done: Boolean(s.done),
          picture,
          theses,
          remember,
        }
      }),
    [course, next],
  )
  const locked = course.subtopics.map((s, i) => ({ s, i })).filter(({ i }) => !isOpen(i))
  const minutes = Math.max(2, Math.round(sections.reduce((n, s) => n + s.theses.length, 0) * 0.4))

  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center md:items-center md:p-6">
      <motion.div
        className="absolute inset-0 bg-sky-950/25"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cheat-title"
        className="relative flex h-full w-full flex-col overflow-hidden bg-white md:h-[min(880px,92dvh)] md:max-w-3xl md:rounded-xl md:shadow-float"
        initial={{ y: 40, opacity: 0, scale: 0.98 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: 40, opacity: 0, scale: 0.98 }}
        transition={spring.soft}
      >
        <div
          className="flex shrink-0 items-start gap-3 border-b border-line px-5 pb-4 pt-4 md:px-7"
          style={{ paddingTop: 'max(16px, env(safe-area-inset-top))' }}
        >
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-cloud-soft">
            <NotebookText className="h-5 w-5 text-cloud-deep" strokeWidth={1.75} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="cheat-title" className="text-[22px] font-semibold leading-tight tracking-tight text-ink">
              {L('Шпаргалка курса', 'Шпаргалка курсу')}
            </h2>
            <p className="truncate text-[14px] font-semibold text-ink-muted">{course.title}</p>
            <p className="mt-1 flex items-center gap-1.5 text-[13px] font-medium text-cloud-deep">
              <Clock className="h-3.5 w-3.5" strokeWidth={1.75} />
              {L(
                `≈ ${minutes} мин на повторение · открыто ${sections.length} из ${course.subtopics.length}`,
                `≈ ${minutes} хв на повторення · відкрито ${sections.length} з ${course.subtopics.length}`,
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={L('Закрыть шпаргалку', 'Закрити шпаргалку')}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-cloud-mist text-ink-muted hover:text-cloud-deep"
          >
            <X className="h-5 w-5" strokeWidth={1.75} />
          </button>
        </div>

        <div
          className="min-h-0 flex-1 overflow-y-auto px-5 py-5 md:px-7"
          style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 24px)' }}
        >
          <ol className="space-y-5">
            {sections.map((s) => (
              <li key={s.id} className="rounded-xl border border-line p-4 md:p-5">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-[13px] font-semibold ${
                      s.done ? 'bg-slate-100 text-slate-500' : 'bg-cloud-accent text-white'
                    }`}
                  >
                    {s.done ? (
                      <CircleCheck className="h-4 w-4" strokeWidth={1.75} />
                    ) : (
                      <Play className="ml-0.5 h-3.5 w-3.5" fill="currentColor" />
                    )}
                  </span>
                  <h3 className="min-w-0 flex-1 text-[18px] font-semibold leading-tight text-ink">
                    {s.index + 1}. {s.title}
                  </h3>
                  <span className={`shrink-0 text-[12px] font-semibold ${s.done ? 'text-slate-400' : 'text-cloud-accent'}`}>
                    {s.done ? L('пройдено', 'пройдено') : L('сейчас', 'зараз')}
                  </span>
                </div>

                <div className={`mt-4 grid gap-4 ${s.picture ? 'md:grid-cols-[220px_minmax(0,1fr)]' : ''}`}>
                  {s.picture && <CheatPicture id={s.picture} alt={s.title} />}
                  <ul className="space-y-2.5">
                    {s.theses.map((t, k) => (
                      <li key={k} className="text-[15px] leading-relaxed text-ink">
                        <span className="font-semibold text-cloud-deep">{t.title}. </span>
                        {t.text}
                      </li>
                    ))}
                  </ul>
                </div>

                {s.remember.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {s.remember.map((r) => (
                      <span
                        key={r}
                        className="rounded-full bg-amber-50 px-3 py-1 font-hand text-[19px] font-medium leading-tight text-amber-700"
                      >
                        {r}
                      </span>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ol>

          {locked.length > 0 && (
            <div className="mt-6 rounded-xl bg-cloud-mist/60 p-4">
              <p className="flex items-center gap-2 text-[14px] font-semibold text-ink-muted">
                <Lock className="h-4 w-4" strokeWidth={1.75} />
                {L('Появятся в шпаргалке, когда дойдёшь до них:', 'З’являться в шпаргалці, коли дійдеш до них:')}
              </p>
              <p className="mt-1.5 text-[14px] leading-relaxed text-ink-faint">
                {locked.map(({ s, i }) => `${i + 1}. ${s.title}`).join(' · ')}
              </p>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  )
}

/** Картинка занятия в шпаргалке: из презентации ученика. */
function CheatPicture({ id, alt }: { id: string; alt: string }) {
  const url = usePictureUrl(id)
  if (!url) return null
  return <img src={url} alt={alt} className="w-full self-start rounded-lg border border-line bg-white object-contain p-1.5" />
}
