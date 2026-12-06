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
import { useState, type ReactNode } from 'react'
import { Button } from '../components/Button'
import { ScreenTitle } from '../components/ScreenTitle'
import { Sheet } from '../components/Sheet'
import { ToneSwitch } from '../components/lesson/LessonControls'
import { checkApiKey, GEMINI_MODEL, type KeyCheck } from '../lib/gemini'
import { rise, spring } from '../lib/motion'
import { playPop } from '../lib/sound'
import { isSpeechSupported } from '../lib/speech'
import { actions, selectSettings, useAppState } from '../lib/store'
import { showToast } from '../lib/toast'

type KeyStatus = KeyCheck | 'saved' | 'removed' | 'checking' | null

const KEY_MESSAGES: Record<Exclude<KeyStatus, null | 'checking'>, { text: string; good: boolean }> = {
  ok: { text: 'Ключ работает — новые курсы будет собирать Gemini.', good: true },
  saved: { text: 'Ключ сохранён в этом браузере.', good: true },
  removed: { text: 'Ключ удалён. Новые курсы будут собираться по шаблону.', good: true },
  invalid: { text: 'Gemini не принял ключ. Проверь, что он скопирован целиком.', good: false },
  quota: { text: 'Ключ верный, но лимит запросов сейчас исчерпан.', good: false },
  network: {
    text: 'Нет связи с Gemini. Проверь интернет. В превью внутри Claude внешние запросы закрыты — там курсы собираются по шаблону.',
    good: false,
  },
}

export function SettingsScreen() {
  const settings = useAppState(selectSettings)
  const [resetOpen, setResetOpen] = useState(false)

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
          Выбери, что именно сбросить. Это действие нельзя отменить.
        </p>
        <div className="mt-5 space-y-3">
          <ConfirmOption
            icon={RotateCcw}
            title="Сбросить прогресс"
            text="Монетки, разбор ошибок и статистика обнулятся. Курсы и настройки останутся."
            onClick={() => {
              actions.resetProgress()
              setResetOpen(false)
              showToast({ tone: 'success', title: 'Прогресс сброшен', text: 'Тропинки начинаются с первой монетки.' })
            }}
          />
          <ConfirmOption
            icon={Trash2}
            title="Удалить все данные"
            text="Удалятся курсы, прогресс, настройки и ключ Gemini. Cloudo станет как при первом запуске."
            danger
            onClick={() => {
              actions.resetAll()
              setResetOpen(false)
              showToast({ tone: 'success', title: 'Все данные удалены', text: 'Cloudo как новенький.' })
            }}
          />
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

  const save = () => {
    actions.setApiKey(value)
    setStatus(value.trim() ? 'saved' : 'removed')
  }

  const check = async () => {
    setStatus('checking')
    const result = await checkApiKey(value)
    setStatus(result)
    // Рабочий ключ сразу сохраняем — меньше лишних нажатий.
    if (result === 'ok' || result === 'quota') actions.setApiKey(value)
  }

  const message = status && status !== 'checking' ? KEY_MESSAGES[status] : null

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
            демо-режим по шаблону.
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
            disabled={!value.trim() || status === 'checking'}
            className="min-h-[44px] flex-1 px-5 text-[15px] sm:flex-none"
          >
            {status === 'checking' && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2.6} />}
            Проверить
          </Button>
        </div>
      </form>

      <div className="mt-3 min-h-[20px]" aria-live="polite">
        <AnimatePresence mode="wait">
          {message && (
            <motion.p
              key={status}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className={`text-[14px] font-bold leading-snug ${message.good ? 'text-cloud-deep' : 'text-rose-500'}`}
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
