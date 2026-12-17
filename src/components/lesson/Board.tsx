import { L } from '../../lib/i18n'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, Layers, MessageCircleQuestion, Sparkles } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FullContent, Tone } from '../../lib/content/types'
import { spring } from '../../lib/motion'
import { playPop } from '../../lib/sound'
import { speak, stopSpeaking } from '../../lib/speech'
import { Button } from '../Button'
import type { CoursePicture } from '../../lib/courses'
import { matchPictures } from '../../lib/content/pictures'
import { usePictureUrl } from '../../lib/pictureStore'
import { ToneSwitch, VoiceButton } from './LessonControls'
import { TutorPanel } from './TutorPanel'

interface BoardProps {
  courseTitle: string
  subtopicTitle: string
  subtopicLabel: string
  content: FullContent
  tone: Tone
  voiceEnabled: boolean
  onToneChange: (tone: Tone) => void
  onVoiceToggle: () => void
  /** «Закрепить на карточках →» */
  onFinish: () => void
  /** Курс собран без Claude — показываем плашку демо-режима над доской */
  demoMode?: boolean
  /** Картинки из презентаций ученика (курс) */
  pictures?: CoursePicture[]
}

/** Шаг 1 урока: интерактивная ИИ-доска с пошаговой отрисовкой. */
export function Board({
  courseTitle,
  subtopicTitle,
  subtopicLabel,
  content,
  tone,
  voiceEnabled,
  onToneChange,
  onVoiceToggle,
  onFinish,
  demoMode = false,
  pictures,
}: BoardProps) {
  const [index, setIndex] = useState(0)
  const [dir, setDir] = useState(1)
  const [zoomed, setZoomed] = useState(false)
  const [tutorOpen, setTutorOpen] = useState(false)
  const closeTutor = useCallback(() => setTutorOpen(false), [])
  const steps = content.steps
  const step = steps[index]
  // Картинка слайда: её выбрал Claude, а в демо-режиме — подбираем по словам слайда.
  const stepPictures = useMemo(() => matchPictures(steps, pictures ?? [], demoMode), [steps, pictures, demoMode])
  const pictureId = stepPictures[index]
  const pictureUrl = usePictureUrl(pictureId)
  const isLast = index === steps.length - 1
  const text = tone === 'tutor' ? step.tutor : step.gossip
  // Рукописный блок — отдельный лайфхак, а не повтор объяснения.
  const notes = (step.tip ? [step.tip] : tone === 'tutor' ? step.tutorNotes : step.gossipNotes).filter(
    (n) => !text.toLowerCase().includes(n.toLowerCase()),
  )

  const go = useCallback(
    (delta: number) => {
      const next = index + delta
      if (next < 0 || next >= steps.length) return
      playPop()
      setDir(delta)
      setIndex(next)
    },
    [index, steps.length],
  )

  // Озвучка: читаем текущий шаг в выбранном тоне; при смене шага/тона — заново.
  useEffect(() => {
    if (!voiceEnabled) {
      stopSpeaking()
      return
    }
    const t = window.setTimeout(() => speak(`${step.title}. ${text}`), 250)
    return () => clearTimeout(t)
  }, [voiceEnabled, step.title, text])

  useEffect(() => () => stopSpeaking(), [])

  // Стрелки ← → листают шаги, Enter на последнем шаге — к карточкам.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || tutorOpen) return
      if (e.key === 'ArrowRight') go(1)
      if (e.key === 'ArrowLeft') go(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, tutorOpen])

  return (
    <div className="relative flex h-full flex-col">
      {/* Шапка доски: прогресс слайдов, озвучка и тон */}
      <div className="shrink-0 px-4 pt-2 md:px-8">
        <div className="flex items-center gap-3">
          <div
            className="flex min-w-0 flex-1 items-center gap-1.5"
            aria-label={L(`Шаг ${index + 1} из ${steps.length}`, `Крок ${index + 1} з ${steps.length}`)}
          >
            {steps.map((_, i) => (
              <div key={i} className="h-2 flex-1 overflow-hidden rounded-full bg-cloud-soft">
                <motion.div
                  className="h-full rounded-full bg-cloud-accent"
                  initial={false}
                  animate={{ width: i <= index ? '100%' : '0%' }}
                  transition={spring.soft}
                />
              </div>
            ))}
          </div>

          <div className="hidden items-center gap-2 sm:flex">
            <VoiceButton enabled={voiceEnabled} onToggle={onVoiceToggle} />
            <ToneSwitch value={tone} onChange={onToneChange} />
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2 sm:hidden">
          <ToneSwitch value={tone} onChange={onToneChange} />
          <VoiceButton enabled={voiceEnabled} onToggle={onVoiceToggle} />
        </div>
      </div>

      {/* Холст-доска */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-4 md:px-8 md:pt-5">
        <div className="board-paper relative mx-auto flex min-h-full max-w-6xl flex-col rounded-xl border border-line p-5 md:p-8">
          {demoMode && (
            <p
              role="note"
              className="mb-4 flex items-start gap-2 rounded-lg bg-amber-50 px-3.5 py-2.5 text-[13px] font-medium leading-snug text-amber-800 md:text-[14px]"
            >
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>
                {L(
                  'Демо-режим: урок собран по шаблону, без ИИ. Создай курс заново, чтобы ИИ разобрал именно твою тему.',
                  'Демо-режим: урок зібрано за шаблоном, без ШІ. Створи курс заново, щоб ШІ розібрав саме твою тему.',
                )}
              </span>
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="min-w-0 truncate text-[13px] font-semibold text-cloud-accent">
              {subtopicLabel} · {subtopicTitle}
            </p>
            <div className="flex items-center gap-2">
              <motion.button
                type="button"
                onClick={() => {
                  playPop()
                  setTutorOpen(true)
                }}
                whileTap={{ scale: 0.95 }}
                transition={spring.snappy}
                className="inline-flex h-12 items-center gap-2 rounded-lg bg-cloud-accent px-3.5 text-[14px] font-semibold text-white shadow-button sm:px-4"
              >
                <MessageCircleQuestion className="h-5 w-5" strokeWidth={1.75} />
                <span className="hidden sm:inline">{L('Спросить репетитора', 'Запитати репетитора')}</span>
                <span className="sm:hidden">{L('Спросить', 'Запитати')}</span>
              </motion.button>
            </div>
          </div>

          <AnimatePresence mode="wait" custom={dir} initial={false}>
            <motion.div
              key={index}
              custom={dir}
              initial={{ opacity: 0, x: dir * 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: dir * -24 }}
              transition={spring.soft}
              className="flex flex-1 flex-col"
            >
              <h2 className="mt-1 text-[26px] font-semibold leading-tight tracking-tight text-ink [text-wrap:balance] md:text-[34px]">
                {step.title}
              </h2>

              <div
                className={`mt-5 grid flex-1 gap-6 md:gap-10 ${
                  pictureUrl ? 'md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]' : 'max-w-3xl'
                }`}
              >
                {pictureUrl && (
                  <button
                    type="button"
                    onClick={() => setZoomed(true)}
                    aria-label={L('Открыть картинку крупно', 'Відкрити картинку великою')}
                    className="w-full self-start overflow-hidden rounded-lg border border-line bg-white p-2 md:p-3"
                  >
                    <img src={pictureUrl} alt={step.title} className="max-h-[52vh] w-full rounded-md object-contain" />
                  </button>
                )}

                <div className="flex flex-col">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.p
                      key={`${index}-${tone}`}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.25 }}
                      className={`leading-relaxed text-ink ${pictureUrl ? 'text-[17px] md:text-[18px]' : 'text-[18px] md:text-[21px]'}`}
                    >
                      {text}
                    </motion.p>
                  </AnimatePresence>

                  <ul className="mt-5 space-y-2" aria-label={L('Заметки на полях', 'Нотатки на полях')}>
                    {notes.map((note, i) => (
                      <HandNote key={`${index}-${tone}-${i}`} text={note} delay={0.6 + i * 0.55} tone={tone} index={i} />
                    ))}
                  </ul>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      <AnimatePresence>
        {zoomed && pictureUrl && (
          <motion.button
            type="button"
            onClick={() => setZoomed(false)}
            aria-label={L('Закрыть картинку', 'Закрити картинку')}
            className="fixed inset-0 z-[60] grid place-items-center bg-sky-950/70 p-4 md:p-10"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <img src={pictureUrl} alt={step.title} className="max-h-full max-w-full rounded-lg bg-white object-contain" />
          </motion.button>
        )}
      </AnimatePresence>

      <TutorPanel
        open={tutorOpen}
        onClose={closeTutor}
        courseTitle={courseTitle}
        subtopicTitle={subtopicTitle}
        content={content}
        stepIndex={index}
        tone={tone}
      />

      {/* Навигация по шагам */}
      <div
        className="shrink-0 border-t border-line bg-white px-4 pt-3 md:px-8"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 14px)' }}
      >
        <div className="mx-auto flex max-w-6xl items-center gap-3">
          <Button
            variant="soft"
            onClick={() => go(-1)}
            disabled={index === 0}
            className="px-4 md:px-6"
            aria-label={L('Назад', 'Назад')}
          >
            <ArrowLeft className="h-5 w-5" strokeWidth={1.75} />
            <span className="hidden sm:inline">{L('Назад', 'Назад')}</span>
          </Button>
          {isLast ? (
            <Button onClick={onFinish} className="ml-auto flex-1 whitespace-nowrap px-4 sm:flex-none sm:px-6">
              <Layers className="hidden h-5 w-5 sm:block" strokeWidth={1.75} />
              {L('Закрепить на карточках', 'Закріпити на картках')}
              <ArrowRight className="h-5 w-5 shrink-0" strokeWidth={1.75} />
            </Button>
          ) : (
            <Button onClick={() => go(1)} className="ml-auto flex-1 sm:flex-none sm:px-10">
              {L('Далее', 'Далі')}
              <ArrowRight className="h-5 w-5" strokeWidth={1.75} />
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}

/** Рукописная заметка на полях: проявляется слева направо, как будто пишут маркером. */
function HandNote({ text, delay, tone, index }: { text: string; delay: number; tone: Tone; index: number }) {
  const color = tone === 'gossip' ? 'text-[#F43F5E]' : 'text-cloud-deep'
  const tilt = index % 2 === 0 ? '-1.2deg' : '0.8deg'
  return (
    <motion.li
      className={`font-hand text-[24px] font-medium leading-tight ${color}`}
      style={{ rotate: tilt, transformOrigin: 'left center' }}
      initial={{ clipPath: 'inset(-10% 100% -10% 0)' }}
      animate={{ clipPath: 'inset(-10% 0% -10% 0)' }}
      transition={{ duration: Math.min(1.4, 0.3 + text.length * 0.03), delay, ease: 'linear' }}
    >
      <span className="mr-1.5 opacity-70">{tone === 'gossip' ? '✦' : '→'}</span>
      {text}
    </motion.li>
  )
}
