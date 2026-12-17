import { tidy } from '../content/text'
import { L } from '../i18n'
import { unzipSync, strFromU8 } from 'fflate'
import { newId } from '../courses'
import { picturesFromPdf, picturesFromPptx, type PictureDraft } from './pictures'
import { MAX_FILE_BYTES, formatBytes, type MaterialItem, type MaterialKind } from './types'

/**
 * Чтение материалов прямо в браузере, без сервера:
 * .docx и .pptx — это zip с XML внутри, .txt/.md — обычный текст, PDF — через pdf.js (подгружается только при необходимости).
 */

const MAX_TEXT = 30_000

function decodeXml(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&amp;/g, '&')
}

/** Абзацы из XML Office: текст внутри <x:t>, абзац заканчивается на </x:p>. */
function paragraphs(xml: string, ns: 'w' | 'a'): string[] {
  return xml
    .split(new RegExp(`</${ns}:p>`))
    .map((p) =>
      decodeXml([...p.matchAll(new RegExp(`<${ns}:t(?:\\s[^>]*)?>([^<]*)</${ns}:t>`, 'g'))].map((m) => m[1]).join('')).trim(),
    )
    .filter(Boolean)
}

function extractDocx(bytes: Uint8Array): string {
  const files = unzipSync(bytes, { filter: (f) => f.name === 'word/document.xml' })
  const xml = files['word/document.xml']
  if (!xml) throw new Error(L('В документе не найден текст', 'У документі не знайдено тексту'))
  return paragraphs(strFromU8(xml), 'w').join('\n')
}

function extractPptx(bytes: Uint8Array): string {
  const files = unzipSync(bytes, { filter: (f) => /^ppt\/slides\/slide\d+\.xml$/.test(f.name) })
  const slides = Object.keys(files).sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]))
  if (slides.length === 0) throw new Error(L('В презентации нет слайдов', 'У презентації немає слайдів'))
  // Первый абзац слайда — его заголовок: отдельной строкой, генератор увидит в нём раздел.
  return slides
    .map((name) => {
      const [title, ...rest] = paragraphs(strFromU8(files[name]), 'a')
      if (!title) return ''
      const body = rest.map((p) => (/[.!?…]$/.test(p) ? p : `${p}.`)).join(' ')
      return body ? `${title.replace(/[.:]$/, '')}\n${body}` : title
    })
    .filter(Boolean)
    .join('\n')
}

async function extractPdf(file: File): Promise<string> {
  const pdfjs = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  const doc = await task.promise
  const pages: string[] = []
  for (let i = 1; i <= Math.min(doc.numPages, 80); i++) {
    const content = await (await doc.getPage(i)).getTextContent()
    let line = ''
    const lines: string[] = []
    for (const item of content.items) {
      if (!('str' in item)) continue
      line += item.str
      if (item.hasEOL) {
        lines.push(line.trim())
        line = ''
      } else if (item.str && !item.str.endsWith(' ')) line += ' '
    }
    if (line.trim()) lines.push(line.trim())
    pages.push(lines.filter(Boolean).join('\n'))
  }
  // Освобождаем воркер и память pdf.js
  await task.destroy()
  // Склеиваем строки, разорванные переносом посреди предложения.
  return pages
    .join('\n')
    .replace(/-\n(?=[а-яёієїґa-z])/g, '')
    .replace(/([^.!?…:\n])\n(?=[а-яёієїґa-z])/g, '$1 ')
}

function kindOf(file: File): MaterialKind | null {
  const name = file.name.toLowerCase()
  const type = file.type
  if (name.endsWith('.pptx')) return 'presentation'
  if (name.endsWith('.docx') || name.endsWith('.txt') || name.endsWith('.md') || type === 'text/plain') return 'document'
  if (name.endsWith('.pdf') || type === 'application/pdf') return 'pdf'
  if (type.startsWith('image/')) return 'image'
  if (type.startsWith('video/')) return 'video'
  if (type.startsWith('audio/')) return 'audio'
  return null
}

/** Рисунки — приятный бонус: если их не удалось достать, файл всё равно читается. */
async function safePictures(read: () => Promise<PictureDraft[]>): Promise<PictureDraft[]> {
  try {
    return await read()
  } catch {
    return []
  }
}

const picturesNote = (n: number) =>
  n ? L(` · ${n} ${n === 1 ? 'картинка' : n < 5 ? 'картинки' : 'картинок'}`, ` · ${n} ${n === 1 ? 'картинка' : n < 5 ? 'картинки' : 'картинок'}`) : ''

const readNote = (text: string) =>
  L(`прочитано ${text.length.toLocaleString('ru-RU')} симв.`, `прочитано ${text.length.toLocaleString('uk-UA')} симв.`)

/** Принять файл: определить тип, проверить размер, извлечь текст. Никогда не бросает — ошибка попадает в note. */
export async function readFile(file: File): Promise<MaterialItem> {
  const base = { id: newId(), name: file.name, size: file.size, mime: file.type, file }
  const kind = kindOf(file)
  if (!kind) {
    return {
      ...base,
      kind: 'document',
      status: 'error',
      file: undefined,
      note: L(
        'Этот формат не поддерживается. Подойдут PDF, PowerPoint (.pptx), Word (.docx), .txt и фото.',
        'Цей формат не підтримується. Підійдуть PDF, PowerPoint (.pptx), Word (.docx), .txt і фото.',
      ),
    }
  }
  if (kind === 'video' || kind === 'audio') {
    return {
      ...base,
      kind,
      status: 'error',
      file: undefined,
      note: L(
        'Claude не смотрит видео и аудио — вставь расшифровку или конспект текстом ниже.',
        'Claude не дивиться відео й аудіо — встав розшифровку або конспект текстом нижче.',
      ),
    }
  }
  if (file.size > MAX_FILE_BYTES) {
    return {
      ...base,
      kind,
      status: 'error',
      file: undefined,
      note: L(`Файл ${formatBytes(file.size)} — больше лимита 50 МБ.`, `Файл ${formatBytes(file.size)} — більше за ліміт 50 МБ.`),
    }
  }

  try {
    if (kind === 'document') {
      const text = file.name.toLowerCase().endsWith('.docx')
        ? extractDocx(new Uint8Array(await file.arrayBuffer()))
        : await file.text()
      const clean = tidy(text).trim().slice(0, MAX_TEXT)
      if (!clean) return { ...base, kind, status: 'error', note: L('В файле нет текста', 'У файлі немає тексту') }
      // Текстовые документы не нужны как файл — дальше идёт извлечённый текст.
      return { ...base, kind, status: 'ready', text: clean, file: undefined, note: readNote(clean) }
    }
    if (kind === 'presentation') {
      const bytes = new Uint8Array(await file.arrayBuffer())
      const text = tidy(extractPptx(bytes)).trim().slice(0, MAX_TEXT)
      if (!text) return { ...base, kind, status: 'error', note: L('На слайдах нет текста', 'На слайдах немає тексту') }
      const pictures = await safePictures(() => picturesFromPptx(bytes))
      return {
        ...base,
        kind,
        status: 'ready',
        text,
        file: undefined,
        pictures,
        note: `${readNote(text)} ${L('со слайдов', 'зі слайдів')}${picturesNote(pictures.length)}`,
      }
    }
    if (kind === 'pdf') {
      let text = ''
      try {
        text = tidy(await extractPdf(file))
          .trim()
          .slice(0, MAX_TEXT)
      } catch {
        text = ''
      }
      const pictures = text.length >= 80 ? await safePictures(async () => picturesFromPdf(new Uint8Array(await file.arrayBuffer()))) : []
      return text.length >= 80
        ? { ...base, kind, status: 'ready', text, pictures, note: readNote(text) + picturesNote(pictures.length) }
        : {
            ...base,
            kind,
            status: 'ready',
            note: L('текста нет (скан) — прочитает Claude', 'тексту немає (скан) — прочитає Claude'),
          }
    }
    return { ...base, kind, status: 'ready', note: `${formatBytes(file.size)} · ${L('прочитает Claude', 'прочитає Claude')}` }
  } catch {
    return {
      ...base,
      kind,
      status: 'error',
      file: undefined,
      note: L('Не удалось прочитать файл — возможно, он повреждён', 'Не вдалося прочитати файл — можливо, він пошкоджений'),
    }
  }
}
