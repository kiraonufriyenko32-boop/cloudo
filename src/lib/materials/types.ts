/**
 * Материалы, которые ученик прикладывает к курсу на последнем шаге онбординга.
 * Файлы живут только в памяти во время создания курса — в localStorage сохраняется лишь их список.
 */

export type MaterialKind =
  | 'document' // .docx, .txt, .md — текст читается в браузере
  | 'presentation' // .pptx — текст слайдов читается в браузере
  | 'pdf' // текст читается в браузере; сам файл уходит в Gemini (видит и картинки)
  | 'image' // фото страницы учебника, схема — только Gemini
  | 'video' // видеофайл — только Gemini
  | 'audio' // запись урока — только Gemini
  | 'youtube' // публичное видео YouTube — только Gemini
  | 'link' // страница, онлайн-игра, викторина — только Gemini (URL context)

export type MaterialStatus = 'reading' | 'ready' | 'error'

export interface MaterialItem {
  id: string
  kind: MaterialKind
  /** Имя файла или адрес ссылки */
  name: string
  size?: number
  mime?: string
  status: MaterialStatus
  /** Текст, извлечённый в браузере (работает и без ключа Gemini) */
  text?: string
  /** Сам файл — для отправки в Gemini */
  file?: File
  /** Адрес для youtube / link */
  url?: string
  /** Пояснение к состоянию: «прочитано 3 200 символов», «слишком большой» и т. п. */
  note?: string
}

/** Сохранённое описание материала (без содержимого) — для бейджа на курсе. */
export interface MaterialRef {
  kind: MaterialKind
  name: string
}

export const MAX_FILE_BYTES = 50 * 1024 * 1024
export const MAX_TOTAL_BYTES = 60 * 1024 * 1024

/** Можно ли использовать материал без Gemini (есть извлечённый текст). */
export const usableOffline = (m: MaterialItem) => m.status === 'ready' && !!m.text && m.text.trim().length > 0

/** Материал, который понимает только Gemini (сам файл или ссылка). */
export const needsGemini = (m: MaterialItem) =>
  m.status === 'ready' && (m.kind === 'image' || m.kind === 'video' || m.kind === 'audio' || m.kind === 'youtube' || m.kind === 'link' || (m.kind === 'pdf' && !usableOffline(m)))

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} Б`
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} КБ`
  return `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0).replace('.', ',')} МБ`
}
