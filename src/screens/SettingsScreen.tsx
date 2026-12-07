import { L } from '../lib/i18n'
import { AnimatePresence, motion } from 'framer-motion'
import {
  CircleCheck,
  Eye,
  EyeOff,
  KeyRound,
  Languages,
  Loader2,
  MessageCircle,
  Mic,
  RotateCcw,
  Sparkles,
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
import type { Lang } from '../lib/i18n'
import { CLAUDE_APP_URL, useClaudeAvailability } from '../lib/ai'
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
      return {
        text: L(
          `Ключ работает! Ответила модель ${status.model} — новые курсы будет собирать Gemini.`,
          `Ключ працює! Відповіла модель ${status.model} — нові курси збиратиме Gemini.`,
        ),
        good: true,
      }
    case 'error':
      return { text: L(`Ошибка Google API: ${status.message}`, `Помилка Google API: ${status.message}`), good: false }
    case 'busy':
      return {
        text: L(
          `Ключ принят и сохранён, но Gemini сейчас перегружен — попробуй через пару минут. Ответ Google: ${status.message}`,
          `Ключ прийнято і збережено, але Gemini зараз перевантажений — спробуй за кілька хвилин. Відповідь Google: ${status.message}`,
        ),
        good: false,
        warn: true,
      }
    case 'saved':
      return { text: L('Ключ сохранён в этом браузере.', 'Ключ збережено в цьому браузері.'), good: true }
    case 'removed':
      return { text: L('Ключ удалён. Новые курсы будут собираться в демо-режиме.', 'Ключ видалено. Нові курси збиратимуться в демо-режимі.'), good: true }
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
      <ScreenTitle eyebrow={L('Под себя', 'Під себе')} title={L('Настройки', 'Налаштування')} />

      <LanguageSection value={settings.lang} />

      <EngineSection value={settings.aiEngine} hasKey={Boolean(settings.apiKey)} />

      <ApiKeySection savedKey={settings.apiKey} />

      <motion.section variants={rise} className="mt-6" aria-labelledby="learning-title">
        <h2 id="learning-title" className="mb-3 text-lg font-extrabold text-ink">
          {L('Обучение', 'Навчання')}
        </h2>
        <ul className="divide-y divide-cloud-soft overflow-hidden rounded-3xl border-2 border-cloud-soft bg-white">
          <li className="flex flex-wrap items-center gap-3 px-4 py-3">
            <RowIcon icon={MessageCircle} />
            <span className="min-w-[140px] flex-1">
              <span className="block text-base font-bold text-ink">{L('Тон объяснения', 'Тон пояснення')}</span>
              <span className="block text-[13px] font-semibold text-ink-faint">{L('По умолчанию на доске', 'За замовчуванням на дошці')}</span>
            </span>
            <ToneSwitch value={settings.tone} onChange={actions.setTone} />
          </li>
          <li>
            <SwitchRow
              icon={settings.soundEnabled ? Volume2 : VolumeX}
              title={L('Звуковые эффекты', 'Звукові ефекти')}
              hint={L('Щелчки монеток, карточки и аккорд успеха', 'Клацання монеток, картки й акорд успіху')}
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
              title={L('Озвучка доски', 'Озвучення дошки')}
              hint={isSpeechSupported() ? L('Читать объяснения вслух', 'Читати пояснення вголос') : L('Недоступна в этом браузере', 'Недоступне в цьому браузері')}
              on={settings.voiceEnabled}
              disabled={!isSpeechSupported()}
              onToggle={() => actions.setVoiceEnabled(!settings.voiceEnabled)}
            />
          </li>
        </ul>
      </motion.section>

      <motion.section variants={rise} className="mt-6" aria-labelledby="data-title">
        <h2 id="data-title" className="mb-3 text-lg font-extrabold text-ink">
          {L('Данные', 'Дані')}
        </h2>
        <div className="rounded-3xl border-2 border-cloud-soft bg-white p-4">
          <p className="text-[14px] leading-relaxed text-ink-muted">
            {L('Курсы, прогресс и ключ хранятся только в этом браузере (localStorage).', 'Курси, прогрес і ключ зберігаються тільки в цьому браузері (localStorage).')}
          </p>
          <button
            type="button"
            onClick={() => setResetOpen(true)}
            className="mt-3 inline-flex min-h-[48px] items-center gap-2 rounded-2xl border-2 border-rose-200 px-4 text-[15px] font-extrabold text-rose-500 hover:bg-rose-50"
          >
            <RotateCcw className="h-5 w-5" strokeWidth={2.4} />
            {L('Сбросить прогресс…', 'Скинути прогрес…')}
          </button>
        </div>
      </motion.section>

      <motion.p variants={rise} className="mt-6 text-center text-[13px] font-semibold text-ink-faint">
        {L('Cloudo · версия 1.0', 'Cloudo · версія 1.0')}
      </motion.p>

      <Sheet open={resetOpen} onClose={() => setResetOpen(false)} eyebrow={L('Осторожно', 'Обережно')} title={L('Начать заново?', 'Почати заново?')}>
        <p className="text-[15px] leading-relaxed text-ink-muted">
          {L(
            'Всё начнётся с чистого листа: 0 пройденных подтем, без ошибок и статистики. Это действие нельзя отменить.',
            'Усе почнеться з чистого аркуша: 0 пройдених підтем, без помилок і статистики. Цю дію не можна скасувати.',
          )}
        </p>
        <div className="mt-5 space-y-3">
          <ConfirmOption
            icon={RotateCcw}
            title={L('Начать с нуля', 'Почати з нуля')}
            text={
              hasKey
                ? L('Удалятся все курсы, монетки, разбор ошибок, статистика и настройки. Ключ Gemini останется.', 'Видаляться всі курси, монетки, розбір помилок, статистика й налаштування. Ключ Gemini залишиться.')
                : L('Удалятся все курсы, монетки, разбор ошибок, статистика и настройки.', 'Видаляться всі курси, монетки, розбір помилок, статистика й налаштування.')
            }
            onClick={() => {
              actions.resetAll(true)
              setResetOpen(false)
              showToast({
                tone: 'success',
                title: L('Прогресс сброшен', 'Прогрес скинуто'),
                text: L('Cloudo как новенький — создай первый курс.', 'Cloudo як новенький — створи перший курс.'),
              })
            }}
          />
          {hasKey && (
            <ConfirmOption
              icon={Trash2}
              title={L('Удалить всё, включая ключ', 'Видалити все, разом із ключем')}
              text={L('То же самое, плюс ключ Gemini. Cloudo станет как при первом открытии.', 'Те саме, плюс ключ Gemini. Cloudo стане як під час першого відкриття.')}
              danger
              onClick={() => {
                actions.resetAll(false)
                setResetOpen(false)
                showToast({
                  tone: 'success',
                  title: L('Все данные удалены', 'Усі дані видалено'),
                  text: L('Cloudo как при первом открытии.', 'Cloudo як під час першого відкриття.'),
                })
              }}
            />
          )}
        </div>
        <Button variant="soft" className="mt-4 w-full" onClick={() => setResetOpen(false)}>
          {L('Отмена', 'Скасувати')}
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
            {L(
              `С ключом новые курсы собирает ${GEMINI_MODEL}: подтемы, схемы для доски и карточки под твою тему. Без ключа — демо-режим.`,
              `З ключем нові курси збирає ${GEMINI_MODEL}: підтеми, схеми для дошки і картки під твою тему. Без ключа — демо-режим.`,
            )}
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
          {L('Личный ключ', 'Особистий ключ')}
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
            placeholder={L('AQ.… или AIza…', 'AQ.… або AIza…')}
            autoComplete="off"
            spellCheck={false}
            className="h-12 w-full rounded-2xl border-2 border-cloud-soft bg-white pl-4 pr-12 text-base font-semibold text-ink placeholder:text-ink-faint/70 focus:border-cloud-accent focus:outline-none focus-visible:ring-0"
          />
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? L('Скрыть ключ', 'Сховати ключ') : L('Показать ключ', 'Показати ключ')}
            className="absolute right-1 top-1 grid h-10 w-10 place-items-center rounded-xl text-ink-faint hover:text-cloud-deep"
          >
            {visible ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <Button type="submit" disabled={!dirty} className="min-h-[44px] flex-1 px-5 text-[15px] sm:flex-none">
            {L('Сохранить', 'Зберегти')}
          </Button>
          <Button
            variant="soft"
            onClick={() => void check()}
            disabled={!value.trim() || checking}
            className="min-h-[44px] flex-1 px-5 text-[15px] sm:flex-none"
          >
            {checking && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2.6} />}
            {L('Проверить API-ключ', 'Перевірити API-ключ')}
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
              {L('Отправляю тестовый запрос в Gemini — это может занять до 30 секунд…', 'Надсилаю тестовий запит у Gemini — це може зайняти до 30 секунд…')}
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
        {L('Ключ (начинается с AQ. или AIza) можно получить бесплатно в', 'Ключ (починається з AQ. або AIza) можна безкоштовно отримати в')}{' '}
        <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="text-cloud-deep underline underline-offset-2">
          Google AI Studio
        </a>
        {L('. Он хранится только в этом браузере.', '. Він зберігається тільки в цьому браузері.')}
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

const LANGS: { id: Lang; label: string; hint: string }[] = [
  { id: 'uk', label: 'Українська', hint: 'Весь сайт українською' },
  { id: 'ru', label: 'Русский', hint: 'Интерфейс на русском' },
]

/** Язык интерфейса. Учебный контент в обоих режимах — на украинском. */
function LanguageSection({ value }: { value: Lang }) {
  return (
    <motion.section variants={rise} className="mb-6" aria-labelledby="lang-title">
      <h2 id="lang-title" className="mb-3 flex items-center gap-2 text-lg font-extrabold text-ink">
        <Languages className="h-5 w-5 text-cloud-accent" strokeWidth={2.4} />
        {L('Язык', 'Мова')}
      </h2>
      <div role="radiogroup" aria-labelledby="lang-title" className="grid grid-cols-2 gap-3">
        {LANGS.map((l) => {
          const active = l.id === value
          return (
            <motion.button
              key={l.id}
              type="button"
              role="radio"
              aria-checked={active}
              lang={l.id}
              onClick={() => {
                if (active) return
                playPop()
                actions.setLang(l.id)
              }}
              whileTap={{ scale: 0.97 }}
              transition={spring.snappy}
              className={`rounded-3xl border-2 p-4 text-left transition-colors ${
                active ? 'border-cloud-accent bg-cloud-soft' : 'border-cloud-soft bg-white hover:border-cloud-accent/50'
              }`}
            >
              <span className={`block text-base font-extrabold ${active ? 'text-cloud-deep' : 'text-ink'}`}>{l.label}</span>
              <span className="mt-0.5 block text-[13px] font-semibold text-ink-faint">{l.hint}</span>
            </motion.button>
          )
        })}
      </div>
    </motion.section>
  )
}

/** Какая модель пишет курсы и отвечает в чате. */
function EngineSection({ value, hasKey }: { value: 'claude' | 'gemini'; hasKey: boolean }) {
  const claude = useClaudeAvailability()
  const options = [
    {
      id: 'claude' as const,
      title: 'Claude',
      hint:
        claude === 'yes'
          ? L('Работает: тратит твои лимиты Claude, ключ не нужен', 'Працює: витрачає твої ліміти Claude, ключ не потрібен')
          : claude === 'checking'
            ? L('Проверяю…', 'Перевіряю…')
            : L('Работает, когда Cloudo открыт в Claude', 'Працює, коли Cloudo відкрито в Claude'),
      ok: claude === 'yes',
    },
    {
      id: 'gemini' as const,
      title: 'Gemini',
      hint: hasKey ? L('Ключ добавлен ниже', 'Ключ додано нижче') : L('Нужен ключ Gemini — ниже', 'Потрібен ключ Gemini — нижче'),
      ok: hasKey,
    },
  ]
  return (
    <motion.section variants={rise} className="mb-6" aria-labelledby="engine-title">
      <h2 id="engine-title" className="mb-3 flex items-center gap-2 text-lg font-extrabold text-ink">
        <Sparkles className="h-5 w-5 text-cloud-accent" strokeWidth={2.4} />
        {L('Искусственный интеллект', 'Штучний інтелект')}
      </h2>
      <div role="radiogroup" aria-labelledby="engine-title" className="grid grid-cols-2 gap-3">
        {options.map((o) => {
          const active = o.id === value
          return (
            <motion.button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => {
                if (active) return
                playPop()
                actions.setAiEngine(o.id)
              }}
              whileTap={{ scale: 0.97 }}
              transition={spring.snappy}
              className={`rounded-3xl border-2 p-4 text-left transition-colors ${
                active ? 'border-cloud-accent bg-cloud-soft' : 'border-cloud-soft bg-white hover:border-cloud-accent/50'
              }`}
            >
              <span className={`flex items-center gap-1.5 text-base font-extrabold ${active ? 'text-cloud-deep' : 'text-ink'}`}>
                {o.title}
                {o.ok && <CircleCheck className="h-4 w-4 text-emerald-500" strokeWidth={2.6} />}
              </span>
              <span className="mt-0.5 block text-[13px] font-semibold leading-snug text-ink-faint">{o.hint}</span>
            </motion.button>
          )
        })}
      </div>
      {value === 'claude' && claude === 'no' && (
        <p className="mt-3 text-[13px] font-semibold leading-snug text-ink-muted">
          {L(
            hasKey ? 'Здесь Claude недоступен, поэтому пока работает Gemini. ' : 'Здесь Claude недоступен. ',
            hasKey ? 'Тут Claude недоступний, тому поки працює Gemini. ' : 'Тут Claude недоступний. ',
          )}
          <a href={CLAUDE_APP_URL} target="_blank" rel="noreferrer" className="font-extrabold text-cloud-deep underline">
            {L('Открыть Cloudo в Claude', 'Відкрити Cloudo в Claude')}
          </a>
        </p>
      )}
    </motion.section>
  )
}
