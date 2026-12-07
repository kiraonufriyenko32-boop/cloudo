import { L } from '../../lib/i18n'
import { AnimatePresence, motion } from 'framer-motion'
import { Lightbulb, Send, Sparkles, Wand2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { answerFromMaterial, simplerAnswer } from '../../lib/content/tutorFallback'
import type { FullContent, Tone } from '../../lib/content/types'
import { activeEngine, askTutor } from '../../lib/ai'
import type { TutorTurn } from '../../lib/prompts'
import { spring } from '../../lib/motion'
import { playPop } from '../../lib/sound'

interface Message extends TutorTurn {
  id: number
  /** Откуда ответ: Claude или материал урока */
  source?: 'claude' | 'material' | 'material-fallback'
}

interface TutorPanelProps {
  open: boolean
  onClose: () => void
  courseTitle: string
  subtopicTitle: string
  content: FullContent
  stepIndex: number
  tone: Tone
}

const GREETING: Record<Tone, (title: string) => string> = {
  tutor: (t) =>
    `Привіт! Я поруч. Запитай що завгодно про слайд «${t}» — або натисни «${L('Объясни ещё проще', 'Поясни ще простіше')}».`,
  gossip: (t) => `Привіт-привіт! Що незрозуміло в «${t}»? Питай, розкладу по поличках і без занудства.`,
}

const sourceLabel = (): Record<NonNullable<Message['source']>, string> => ({
  claude: L('ответ Claude', 'відповідь Claude'),
  material: L('подсказка из материала урока', 'підказка з матеріалу уроку'),
  'material-fallback': L('ИИ недоступен — подсказка из материала урока', 'ШІ недоступний — підказка з матеріалу уроку'),
})

let msgId = 0

/** Мини-чат с репетитором по текущему слайду. Справа на iPad/компьютере, шторкой снизу на телефоне. */
export function TutorPanel({ open, onClose, courseTitle, subtopicTitle, content, stepIndex, tone }: TutorPanelProps) {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const simplerLevel = useRef<Record<number, number>>({})
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const step = content.steps[stepIndex]

  // Приветствие при первом открытии и при смене слайда.
  const greetedFor = useRef<number | null>(null)
  useEffect(() => {
    if (!open || greetedFor.current === stepIndex) return
    greetedFor.current = stepIndex
    setMessages((m) => [...m, { id: ++msgId, role: 'tutor', text: GREETING[tone](step.title) }])
  }, [open, stepIndex, tone, step.title])

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, busy])

  // Esc закрывает сначала панель, а не весь урок.
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    if (window.matchMedia('(pointer: fine)').matches) inputRef.current?.focus()
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open, onClose])

  const ask = async (question: string, simpler = false) => {
    if (busy) return
    playPop()
    const history = messages.filter((m) => m.role === 'user' || m.source === 'claude').map(({ role, text }) => ({ role, text }))
    setMessages((m) => [...m, { id: ++msgId, role: 'user', text: question }])
    setInput('')
    setBusy(true)

    const level = simplerLevel.current[stepIndex] ?? 0
    if (simpler) simplerLevel.current[stepIndex] = level + 1
    const local = () =>
      simpler
        ? simplerAnswer(content, stepIndex, tone, level)
        : answerFromMaterial(content, stepIndex, tone, question, messages.length)

    const engine = await activeEngine()
    let reply: Message
    if (engine) {
      try {
        const text = await askTutor(engine, { courseTitle, subtopicTitle, step, tone, question, history, simpler })
        reply = { id: ++msgId, role: 'tutor', text, source: 'claude' }
      } catch {
        reply = { id: ++msgId, role: 'tutor', text: local(), source: 'material-fallback' }
      }
    } else {
      // Небольшая пауза — чтобы ответ не «выпрыгивал» мгновенно и читался как реплика.
      await new Promise((r) => setTimeout(r, 450))
      reply = { id: ++msgId, role: 'tutor', text: local(), source: 'material' }
    }
    setMessages((m) => [...m, reply])
    setBusy(false)
  }

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="tutor-backdrop"
            className="absolute inset-0 z-20 bg-sky-950/20 md:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.18 } }}
            onClick={onClose}
          />
          <motion.aside
            key="tutor-panel"
            role="dialog"
            aria-label={L('Спросить репетитора', 'Запитати репетитора')}
            className="absolute inset-x-0 bottom-0 z-30 flex h-[76%] flex-col rounded-t-3xl border-t border-cloud-soft bg-white shadow-float md:inset-x-auto md:bottom-3 md:right-3 md:top-3 md:h-auto md:w-[380px] md:rounded-3xl md:border"
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0, transition: { duration: 0.18 } }}
            transition={spring.soft}
          >
            <div className="flex items-center gap-3 border-b border-cloud-mist px-4 py-3">
              <span className="grid h-10 w-10 place-items-center rounded-2xl bg-cloud-soft">
                <Sparkles className="h-5 w-5 text-cloud-deep" strokeWidth={2.4} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-base font-extrabold text-ink">{L('Репетитор', 'Репетитор')}</p>
                <p className="truncate text-[12px] font-semibold text-ink-faint">
                  {tone === 'tutor'
                    ? L('Дружелюбный репетитор', 'Доброзичливий репетитор')
                    : L('На мемах и сплетнях', 'На мемах і плітках')}{' '}
                  · {L('слайд', 'слайд')} «{step.title}»
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={L('Закрыть чат', 'Закрити чат')}
                className="grid h-10 w-10 place-items-center rounded-xl bg-cloud-mist text-ink-muted hover:text-cloud-deep"
              >
                <X className="h-5 w-5" strokeWidth={2.6} />
              </button>
            </div>

            <div ref={listRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
              {messages.map((m) => (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={spring.soft}
                  className={m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}
                >
                  <div className={`max-w-[88%] ${m.role === 'user' ? 'items-end' : 'items-start'} flex flex-col`}>
                    <p
                      className={`rounded-2xl px-3.5 py-2.5 text-[15px] leading-relaxed ${
                        m.role === 'user' ? 'rounded-br-md bg-cloud-accent text-white' : 'rounded-bl-md bg-cloud-mist text-ink'
                      }`}
                    >
                      {m.text}
                    </p>
                    {m.source && (
                      <span className="mt-1 px-1 text-[11px] font-semibold text-ink-faint">{sourceLabel()[m.source]}</span>
                    )}
                  </div>
                </motion.div>
              ))}
              {busy && (
                <div className="flex gap-1 px-2 py-1" aria-label={L('Репетитор печатает', 'Репетитор друкує')}>
                  {[0, 1, 2].map((i) => (
                    <motion.span
                      key={i}
                      className="h-2 w-2 rounded-full bg-cloud-accent"
                      animate={{ opacity: [0.3, 1, 0.3], y: [0, -3, 0] }}
                      transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }}
                    />
                  ))}
                </div>
              )}
            </div>

            <div
              className="border-t border-cloud-mist px-3 pb-3 pt-2.5"
              style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}
            >
              <div className="no-scrollbar mb-2 flex gap-2 overflow-x-auto">
                <QuickButton
                  icon={Wand2}
                  label={L('Объясни ещё проще', 'Поясни ще простіше')}
                  disabled={busy}
                  onClick={() => void ask(L('Объясни ещё проще', 'Поясни ще простіше'), true)}
                />
                <QuickButton
                  icon={Lightbulb}
                  label={L('Приведи пример', 'Наведи приклад')}
                  disabled={busy}
                  onClick={() => void ask(L('Приведи пример', 'Наведи приклад'))}
                />
              </div>
              <form
                className="flex items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  const q = input.trim()
                  if (q) void ask(q)
                }}
              >
                <label htmlFor="tutor-input" className="sr-only">
                  {L('Вопрос репетитору', 'Запитання репетиторові')}
                </label>
                <input
                  ref={inputRef}
                  id="tutor-input"
                  value={input}
                  onChange={(e) => setInput(e.target.value.slice(0, 400))}
                  placeholder={L('Спроси про этот слайд…', 'Запитай про цей слайд…')}
                  autoComplete="off"
                  className="h-12 min-w-0 flex-1 rounded-2xl border-2 border-cloud-soft bg-white px-4 text-base text-ink placeholder:text-ink-faint/70 focus:border-cloud-accent focus:outline-none focus-visible:ring-0"
                />
                <button
                  type="submit"
                  disabled={!input.trim() || busy}
                  aria-label={L('Отправить', 'Надіслати')}
                  className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-cloud-accent text-white shadow-button disabled:opacity-40 disabled:shadow-none"
                >
                  <Send className="h-5 w-5" strokeWidth={2.4} />
                </button>
              </form>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  )
}

function QuickButton({
  icon: Icon,
  label,
  onClick,
  disabled,
}: {
  icon: typeof Wand2
  label: string
  onClick: () => void
  disabled: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border-2 border-cloud-soft bg-white px-3 text-[13px] font-extrabold text-cloud-deep hover:bg-cloud-mist disabled:opacity-50"
    >
      <Icon className="h-4 w-4" strokeWidth={2.4} />
      {label}
    </button>
  )
}
