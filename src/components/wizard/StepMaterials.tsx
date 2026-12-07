import { L } from '../../lib/i18n'
import { AnimatePresence, motion } from 'framer-motion'
import {
  CircleCheck,
  CirclePlay,
  Clapperboard,
  FileText,
  Gamepad2,
  Image as ImageIcon,
  Link2,
  Loader2,
  Music,
  Plus,
  Presentation,
  TriangleAlert,
  Upload,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useId, useRef, useState, type DragEvent } from 'react'
import { readFile, readLink } from '../../lib/materials/extract'
import {
  MAX_TOTAL_BYTES,
  formatBytes,
  needsGemini,
  type MaterialItem,
  type MaterialKind,
} from '../../lib/materials/types'
import { spring } from '../../lib/motion'
import { playPop } from '../../lib/sound'
import { NOTES_MAX_CHARS } from '../../lib/content/fromNotes'
import { StepHeading } from './StepHeading'

const ICON: Record<MaterialKind, LucideIcon> = {
  document: FileText,
  presentation: Presentation,
  pdf: FileText,
  image: ImageIcon,
  video: Clapperboard,
  audio: Music,
  youtube: CirclePlay,
  link: Link2,
}

const labels = (): Record<MaterialKind, string> => ({
  document: L('Документ', 'Документ'),
  presentation: L('Презентация', 'Презентація'),
  pdf: 'PDF',
  image: L('Фото', 'Фото'),
  video: L('Видео', 'Відео'),
  audio: L('Аудио', 'Аудіо'),
  youtube: 'YouTube',
  link: L('Ссылка', 'Посилання'),
})

const ACCEPT = '.pdf,.pptx,.docx,.txt,.md,application/pdf,text/plain,image/*,video/*,audio/*'

interface StepMaterialsProps {
  items: MaterialItem[]
  onAdd: (item: MaterialItem) => void
  onUpdate: (id: string, item: MaterialItem) => void
  onRemove: (id: string) => void
  notes: string
  onNotesChange: (value: string) => void
  hasKey: boolean
  /** Cloudo открыт в Claude — фото и сканы прочитает Claude */
  claudeReady: boolean
}

/** Шаг 5: материалы курса — файлы, ссылки и текст конспекта. Всё необязательно. */
export function StepMaterials({ items, onAdd, onUpdate, onRemove, notes, onNotesChange, hasKey, claudeReady }: StepMaterialsProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [link, setLink] = useState('')
  const [linkError, setLinkError] = useState('')
  const [dragging, setDragging] = useState(false)
  const notesId = useId()

  const totalBytes = items.reduce((n, m) => n + (m.file?.size ?? 0), 0)
  const waits = (m: MaterialItem) => needsGemini(m) && !hasKey && !(claudeReady && m.kind === 'image')
  const geminiOnly = items.filter(waits)

  const addFiles = (files: FileList | File[]) => {
    for (const file of Array.from(files)) {
      // Сразу показываем карточку «читаю…», потом подменяем результатом.
      const placeholder: MaterialItem = { id: `tmp-${crypto.randomUUID?.() ?? Math.random()}`, kind: 'document', name: file.name, size: file.size, status: 'reading', note: L('читаю…', 'читаю…') }
      onAdd(placeholder)
      void readFile(file).then((item) => onUpdate(placeholder.id, item))
    }
    playPop()
  }

  const addLink = () => {
    if (!link.trim()) return
    const res = readLink(link)
    if ('error' in res) {
      setLinkError(res.error)
      return
    }
    if (items.some((m) => m.url === res.url)) {
      setLinkError(L('Эта ссылка уже добавлена', 'Це посилання вже додано'))
      return
    }
    playPop()
    onAdd(res)
    setLink('')
    setLinkError('')
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files)
  }

  return (
    <div>
      <StepHeading
        title={L('Загрузи материалы', 'Завантаж матеріали')}
        subtitle={L('Необязательно, но так маршрут будет точно по твоему курсу: презентации, параграф учебника, видео, ссылки на YouTube и онлайн-игры.', 'Необов’язково, але так маршрут буде точно за твоїм курсом: презентації, параграф підручника, відео, посилання на YouTube та онлайн-ігри.')}
      />

      {/* Файлы */}
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`flex w-full flex-col items-center gap-2 rounded-3xl border-2 border-dashed px-5 py-6 text-center transition-colors ${
          dragging ? 'border-cloud-accent bg-cloud-soft' : 'border-cloud-soft bg-cloud-mist/50 hover:border-cloud-accent/60'
        }`}
      >
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white shadow-soft">
          <Upload className="h-6 w-6 text-cloud-accent" strokeWidth={2.4} />
        </span>
        <span className="text-base font-extrabold text-ink">{L('Добавить файлы', 'Додати файли')}</span>
        <span className="text-[13px] font-semibold leading-snug text-ink-muted">
          {L('PDF, PowerPoint, Word, фото страниц, видео, аудио · до 50 МБ', 'PDF, PowerPoint, Word, фото сторінок, відео, аудіо · до 50 МБ')}
        </span>
        <span className="mt-1 flex gap-2 text-cloud-accent" aria-hidden>
          {[FileText, Presentation, ImageIcon, Clapperboard, Music].map((Icon, i) => (
            <Icon key={i} className="h-4 w-4" strokeWidth={2.4} />
          ))}
        </span>
      </button>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ACCEPT}
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) addFiles(e.target.files)
          e.target.value = ''
        }}
      />

      {/* Ссылки */}
      <form
        className="mt-4"
        onSubmit={(e) => {
          e.preventDefault()
          addLink()
        }}
      >
        <label htmlFor="material-link" className="mb-1.5 flex items-center gap-1.5 text-[13px] font-extrabold text-ink-muted">
          <Gamepad2 className="h-4 w-4 text-cloud-accent" strokeWidth={2.4} />
          {L('Ссылка на YouTube, онлайн-игру или страницу', 'Посилання на YouTube, онлайн-гру або сторінку')}
        </label>
        <div className="flex gap-2">
          <input
            id="material-link"
            type="text"
            inputMode="url"
            autoCapitalize="off"
            spellCheck={false}
            value={link}
            onChange={(e) => {
              setLink(e.target.value)
              setLinkError('')
            }}
            placeholder="https://youtube.com/watch?v=…"
            autoComplete="off"
            className="h-12 min-w-0 flex-1 rounded-2xl border-2 border-cloud-soft bg-white px-4 text-base text-ink placeholder:text-ink-faint/70 focus:border-cloud-accent focus:outline-none focus-visible:ring-0"
          />
          <button
            type="submit"
            disabled={!link.trim()}
            aria-label={L('Добавить ссылку', 'Додати посилання')}
            className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-cloud-accent text-white shadow-button disabled:opacity-40 disabled:shadow-none"
          >
            <Plus className="h-5 w-5" strokeWidth={3} />
          </button>
        </div>
        {linkError && <p className="mt-1.5 text-[13px] font-bold text-rose-500">{linkError}</p>}
      </form>

      {/* Список материалов */}
      <ul className="mt-4 space-y-2" aria-label={L('Добавленные материалы', 'Додані матеріали')}>
        <AnimatePresence initial={false}>
          {items.map((m) => (
            <MaterialRow key={m.id} item={m} waitsForKey={waits(m)} onRemove={() => onRemove(m.id)} />
          ))}
        </AnimatePresence>
      </ul>

      {totalBytes > MAX_TOTAL_BYTES && (
        <p className="mt-2 text-[13px] font-bold text-rose-500">
          {L(`Вместе файлы весят ${formatBytes(totalBytes)} — больше лимита ${formatBytes(MAX_TOTAL_BYTES)}. Убери самые тяжёлые или замени видео ссылкой на YouTube.`, `Разом файли важать ${formatBytes(totalBytes)} — більше за ліміт ${formatBytes(MAX_TOTAL_BYTES)}. Прибери найважчі або заміни відео посиланням на YouTube.`)}
        </p>
      )}

      {geminiOnly.length > 0 && (
        <div className="mt-3 flex gap-2.5 rounded-2xl bg-amber-50 p-3.5 text-[13px] font-semibold leading-snug text-amber-800">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2.4} />
          <span>
            {claudeReady
              ? L('Видео, YouTube и ссылки смотрит только Gemini — добавь его ключ в Настройках. Фото и тексты прочитает Claude.', 'Відео, YouTube і посилання дивиться тільки Gemini — додай його ключ у Налаштуваннях. Фото й тексти прочитає Claude.')
              : L('Видео, фото, YouTube, ссылки и сканы читает только ИИ — открой Cloudo в Claude или добавь ключ Gemini в Настройках. Без этого курс соберётся из текстов: конспекта, Word, PowerPoint и PDF с текстом.', 'Відео, фото, YouTube, посилання і скани читає тільки ШІ — відкрий Cloudo в Claude або додай ключ Gemini в Налаштуваннях. Без цього курс збереться з текстів: конспекту, Word, PowerPoint і PDF з текстом.')}
          </span>
        </div>
      )}

      {/* Текст конспекта */}
      <div className="mt-6">
        <label htmlFor={notesId} className="mb-1.5 flex items-center gap-1.5 text-[13px] font-extrabold text-ink-muted">
          <FileText className="h-4 w-4 text-cloud-accent" strokeWidth={2.4} />
          {L('Текст конспекта или параграф учебника', 'Текст конспекту або параграф підручника')}
        </label>
        <textarea
          id={notesId}
          value={notes}
          onChange={(e) => onNotesChange(e.target.value.slice(0, NOTES_MAX_CHARS))}
          rows={6}
          placeholder={L('Вставь текст. Заголовки разделов на отдельных строках помогут разбить тему на подтемы.', 'Встав текст. Заголовки розділів на окремих рядках допоможуть розбити тему на підтеми.')}
          className="w-full resize-y rounded-2xl border-2 border-cloud-soft bg-white p-3.5 text-[15px] leading-relaxed text-ink placeholder:text-ink-faint/80 focus:border-cloud-accent focus:outline-none focus-visible:ring-0"
        />
        <p className="mt-1 text-right text-[12px] font-semibold tabular-nums text-ink-faint">
          {notes.length.toLocaleString('ru-RU')} / {NOTES_MAX_CHARS.toLocaleString('ru-RU')}
        </p>
      </div>
    </div>
  )
}

function MaterialRow({ item, waitsForKey, onRemove }: { item: MaterialItem; waitsForKey: boolean; onRemove: () => void }) {
  const Icon = item.status === 'reading' ? Loader2 : ICON[item.kind]
  const tone =
    item.status === 'error' ? 'border-rose-200 bg-rose-50/60' : waitsForKey ? 'border-amber-200 bg-amber-50/50' : 'border-cloud-soft bg-white'

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: 30, transition: { duration: 0.15 } }}
      transition={spring.soft}
      className={`flex items-center gap-3 rounded-2xl border-2 p-3 ${tone}`}
    >
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-cloud-mist">
        <Icon className={`h-5 w-5 text-cloud-deep ${item.status === 'reading' ? 'animate-spin' : ''}`} strokeWidth={2.3} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-extrabold text-ink">{item.name}</span>
        <span
          className={`mt-0.5 flex items-center gap-1 text-[12px] font-semibold leading-snug ${
            item.status === 'error' ? 'text-rose-500' : waitsForKey ? 'text-amber-700' : 'text-ink-faint'
          }`}
        >
          {item.status === 'ready' && !waitsForKey && <CircleCheck className="h-3.5 w-3.5 shrink-0 text-emerald-500" strokeWidth={2.6} />}
          <span>
            {item.status !== 'reading' && `${labels()[item.kind]} · `}
            {waitsForKey ? L('нужен ИИ: Claude или ключ Gemini', 'потрібен ШІ: Claude або ключ Gemini') : item.note}
          </span>
        </span>
      </span>
      <button
        type="button"
        onClick={onRemove}
        aria-label={L(`Убрать ${item.name}`, `Прибрати ${item.name}`)}
        className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-ink-faint hover:bg-white hover:text-rose-500"
      >
        <X className="h-4 w-4" strokeWidth={2.6} />
      </button>
    </motion.li>
  )
}
