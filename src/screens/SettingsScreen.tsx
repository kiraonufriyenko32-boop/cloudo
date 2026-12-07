import { AnimatePresence, motion } from 'framer-motion'
import {
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  MessageCircle,
  Mic,
  RotateCcw,
  Trash2,
  Volume2,
  VolumeX,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from '../components/Button'
import { ScreenTitle } from '../components/ScreenTitle'
import { Sheet } from '../components/Sheet'
import { ToneSwitch } from '../components/lesson/LessonControls'
import { checkApiKey, GEMINI_MODEL } from '../lib/gemini'
import { rise, spring } from '../lib/motion'
import { playPop } from '../lib/sound'
import { isSpeechSupported } from '../lib/speech'
import { actions, selectSettings, useAppState } from '../lib/store'
import { showToast } from '../lib/toast'

type KeyStatus =
  | { kind: 'checking' }
  | { kind: 'ok'; model: string }
  | { kind: 'error'; message: string }
  | { kind: 'busy'; message: string }
  | { kind: 'saved' }
  | { kind: 'removed' }
  | null

function keyMessage(status: KeyStatus): { text: string; good: boolean; warn?: boolean } | null {
  switch (status?.kind) {
    case 'ok':
      return { text: `Ключ работает! Ответила модель ${status.model} — новые курсы будет собирать Gemini.`, good: true }
    case 'error':
      return { text: `Ошибка Google API: ${status.message}`, good: false }
    case 'busy':
      return {
        text: `Ключ принят и сохранён, но Gemini сейчас перегружен — попробуй через пару минут. Ответ Google: ${status.message}`,
        good: false,
        warn: true,
      }
    case 'saved':
      return { text: 'Ключ сохранён в этом браузере.', good: true }
    case 'removed':
      return { text: 'Ключ удалён. Новые курсы будут собираться в демо-режиме.', good: true }
    default:
      return null
  }
}

export function SettingsScreen() {
  const settings = useAppState(selectSettings)
  const [resetOpen, setResetOpen] = useState(false)
  const hasKey = Boolean(settings.apiKey)

  return (
    <>
      <ScreenTitle eyebrow="Под себя" title="Настройки" />

      <ApiKeySection savedKey={settings.apiKey} />

      <motion.section variants={rise} className="mt-6" aria-labelledby="learning-title">
        <h2 id="learning-title" className="mb-3 text-lg font-extrabold text-ink">
          Обучение
        </h2>
        <ul className="divide-y divide-cloud-soft overflow-hidden rounded-3xl border-2 border-cloud-soft bg-white">
          <li className="flex flex-wrap items-center gap-3 px-4 py-3">
            <RowIcon icon={MessageCircle} />
            <span className="min-w-[140px] flex-1">
              <span className="block text-base font-bold text-ink">Тон объяснения</span>
              <span className="block text-[13px] font-semibold text-ink-faint">По умолчанию на доске</span>
            </span>
            <ToneSwitch value={settings.tone} onChange={actions.setTone} />
          </li>
          <li>
            <SwitchRow
              icon={settings.soundEnabled ? Volume2 : VolumeX}
              title="Звуковые эффекты"
              hint="Щелчки монеток, карточки и аккорд успеха"
              on={settings.soundEnabled}
              onToggle={() => {
                const next = !settings.soundEnabled
                actions.setSoundEnabled(next)
                if (next) playPop()
              }}
            />
          </li>
          <li>
            <SwitchRow
              icon={Mic}
              title="Озвучка доски"
              hint={isSpeechSupported() ? 'Читать объяснения вслух' : 'Недоступна в этом браузере'}
              on={settings.voiceEnabled}
              disabled={!isSpeechSupported()}
              onToggle={() => actions.setVoiceEnabled(!settings.voiceEnabled)}
            />
          </li>
        </ul>
      </motion.section>

      <motion.section variants={rise} className="mt-6" aria-labelledby="data-title">
        <h2 id="data-title" className="mb-3 text-lg font-extrabold text-ink">
          Данные
        </h2>
        <div className="rounded-3xl border-2 border-cloud-soft bg-white p-4">
          <p className="text-[14px] leading-relaxed text-ink-muted">
            Курсы, прогресс и ключ хранятся только в этом браузере (localStorage).
          </p>
          <button
            type="button"
            onClick={() => setResetOpen(true)}
            className="mt-3 inline-flex min-h-[48px] items-center gap-2 rounded-2xl border-2 border-rose-200 px-4 text-[15px] font-extrabold text-rose-500 hover:bg-rose-50"
          >
            <RotateCcw className="h-5 w-5" strokeWidth={2.4} />
            Сбросить прогресс…
          </button>
        </div>
      </motion.section>

      <motion.p variants={rise} className="mt-6 text-center text-[13px] font-semibold text-ink-faint">
        Cloudo · версия 1.0
      </motion.p>

      <Sheet open={resetOpen} onClose={() => setResetOpen(false)} eyebrow="Осторожно" title="Начать заново?">
        <p className="text-[15px] leading-relaxed text-ink-muted">
          Всё начнётся с чистого листа: 0 пройденных подтем, без ошибок и статистики. Это действие нельзя отменить.
        </p>
        <div className="mt-5 space-y-3">
          <ConfirmOption
            icon={RotateCcw}
            title="Начать с нуля"
            text={
              hasKey
                ? 'Удалятся все курсы, монетки, разбор ошибок, статистика и настройки. Ключ Gemini останется.'
                : 'Удалятся все курсы, монетки, разбор ошибок, статистика и настройки.'
            }
            onClick={() => {
              actions.resetAll(true)
              setResetOpen(false)
              showToast({ tone: 'success', title: 'Прогресс сброшен', text: 'Cloudo как новенький — создай первый курс.' })
            }}
          />
          {hasKey && (
            <ConfirmOption
              icon={Trash2}
              title="Удалить всё, включая ключ"
              text="То же самое, плюс ключ Gemini. Cloudo станет как при первом открытии."
              danger
              onClick={() => {
                actions.resetAll(false)
                setResetOpen(false)
                showToast({ tone: 'success', title: 'Все данные удалены', text: 'Cloudo как при первом открытии.' })
              }}
            />
          )}
        </div>
        <Button variant="soft" className="mt-4 w-full" onClick={() => setResetOpen(false)}>
          Отмена
        </Button>
      </Sheet>
    </>
  )
}

function ApiKeySection({ savedKey }: { savedKey: string }) {
  const [value, setValue] = useState(savedKey)
  const [visible, setVisible] = useState(false)
  const [status, setStatus] = useState<KeyStatus>(null)
  const dirty = value.trim() !== savedKey

  // Ключ удалили снаружи (например, «Удалить всё») — поле тоже очищаем.
  const prevSaved = useRef(savedKey)
  useEffect(() => {
    if (prevSaved.current && !savedKey && value.trim() === prevSaved.current) {
      setValue('')
      setStatus(null)
    }
    prevSaved.current = savedKey
  }, [savedKey, value])

  const save = () => {
    actions.setApiKey(value)
    setStatus({ kind: value.trim() ? 'saved' : 'removed' })
  }

  const check = async () => {
    setStatus({ kind: 'checking' })
    const result = await checkApiKey(value)
    if (result.ok) {
      setStatus({ kind: 'ok', model: result.model })
      // Рабочий ключ сразу сохраняем — меньше лишних нажатий.
      actions.setApiKey(value)
    } else if (result.busy) {
      // Google принял ключ, просто серверы заняты — ключ сохраняем.
      setStatus({ kind: 'busy', message: result.message })
      actions.setApiKey(value)
    } else setStatus({ kind: 'error', message: result.message })
  }

  const message = keyMessage(status)
  const checking = status?.kind === 'checking'

  return (
    <motion.section variants={rise} aria-labelledby="gemini-title" className="rounded-3xl bg-cloud-mist p-5">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white">
          <KeyRound className="h-5 w-5 text-cloud-deep" strokeWidth={2.3} />
        </span>
        <div className="min-w-0">
          <h2 id="gemini-title" className="text-lg font-extrabold text-ink">
            Gemini API
          </h2>
          <p className="text-[14px] leading-snug text-ink-muted">
            С ключом новые курсы собирает {GEMINI_MODEL}: подтемы, схемы для доски и карточки под твою тему. Без ключа —
            демо-режим.
          </p>
        </div>
      </div>

      <form
        className="mt-4"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <label htmlFor="api-key" className="mb-1.5 block text-[13px] font-extrabold text-ink-muted">
          Личный ключ
        </label>
        <div className="relative">
          <input
            id="api-key"
            type={visible ? 'text' : 'password'}
            value={value}
            onChange={(e) => {
              setValue(e.target.value)
              setStatus(null)
            }}
            placeholder="AQ.… или AIza…"
            autoComplete="off"
            spellCheck={false}
            className="h-12 w-full rounded-2xl border-2 border-cloud-soft bg-white pl-4 pr-12 text-base font-semibold text-ink placeholder:text-ink-faint/70 focus:border-cloud-accent focus:outline-none focus-visible:ring-0"
          />
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? 'Скрыть ключ' : 'Показать ключ'}
            className="absolute right-1 top-1 grid h-10 w-10 place-items-center rounded-xl text-ink-faint hover:text-cloud-deep"
          >
            {visible ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <Button type="submit" disabled={!dirty} className="min-h-[44px] flex-1 px-5 text-[15px] sm:flex-none">
            Сохранить
          </Button>
          <Button
            variant="soft"
            onClick={() => void check()}
            disabled={!value.trim() || checking}
            className="min-h-[44px] flex-1 px-5 text-[15px] sm:flex-none"
          >
            {checking && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2.6} />}
            Проверить API-ключ
          </Button>
        </div>
      </form>

      <div className="mt-3 min-h-[20px]" aria-live="polite">
        <AnimatePresence mode="wait">
          {checking && (
            <motion.p
              key="checking"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="text-[14px] font-bold leading-snug text-ink-muted"
            >
              Отправляю тестовый запрос в Gemini — это может занять до 30 секунд…
            </motion.p>
          )}
          {message && (
            <motion.p
              key={`${status?.kind}-${message.text}`}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className={`break-words text-[14px] font-bold leading-snug ${message.good ? 'text-cloud-deep' : message.warn ? 'text-amber-700' : 'text-rose-500'}`}
            >
              {message.text}
            </motion.p>
          )}
        </AnimatePresence>
      </div>

      <p className="mt-2 text-[13px] font-semibold text-ink-faint">
        Ключ (начинается с AQ. или AIza) можно получить бесплатно в{' '}
        <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="text-cloud-deep underline underline-offset-2">
          Google AI Studio
        </a>
        . Он хранится только в этом браузере.
      </p>
    </motion.section>
  )
}

function RowIcon({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-cloud-mist">
      <Icon className="h-5 w-5 text-cloud-deep" strokeWidth={2.3} />
    </span>
  )
}

function SwitchRow({
  icon,
  title,
  hint,
  on,
  disabled,
  onToggle,
}: {
  icon: LucideIcon
  title: string
  hint: string
  on: boolean
  disabled?: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={onToggle}
      className="flex min-h-[64px] w-full items-center gap-3 px-4 text-left disabled:opacity-50"
    >
      <RowIcon icon={icon} />
      <span className="flex-1">
        <span className="block text-base font-bold text-ink">{title}</span>
        <span className="block text-[13px] font-semibold text-ink-faint">{hint}</span>
      </span>
      <span
        className={`flex h-8 w-[52px] shrink-0 items-center rounded-full p-1 transition-colors duration-200 ${
          on ? 'justify-end bg-cloud-accent' : 'justify-start bg-slate-200'
        }`}
        aria-hidden
      >
        <motion.span layout transition={spring.bouncy} className="h-6 w-6 rounded-full bg-white shadow-sm" />
      </span>
    </button>
  )
}

function ConfirmOption({
  icon: Icon,
  title,
  text,
  danger,
  onClick,
}: {
  icon: LucideIcon
  title: string
  text: ReactNode
  danger?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-start gap-3 rounded-2xl border-2 p-4 text-left transition-colors ${
        danger ? 'border-rose-200 hover:bg-rose-50' : 'border-cloud-soft hover:bg-cloud-mist'
      }`}
    >
      <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${danger ? 'text-rose-500' : 'text-cloud-deep'}`} strokeWidth={2.4} />
      <span>
        <span className={`block text-base font-extrabold ${danger ? 'text-rose-500' : 'text-ink'}`}>{title}</span>
        <span className="mt-0.5 block text-[14px] leading-snug text-ink-muted">{text}</span>
      </span>
    </button>
  )
}
