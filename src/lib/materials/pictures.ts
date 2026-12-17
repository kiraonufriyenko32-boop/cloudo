import { strFromU8, unzipSync } from 'fflate'
import { newId } from '../courses'

/**
 * Картинки из презентаций, как в Notion: достаём рисунки прямо из файла ученика,
 * чтобы на доске были его настоящие иллюстрации, а не нарисованные схемы.
 *
 * .pptx — это zip: рисунки лежат в ppt/media, а в ppt/slides/_rels видно, на каком слайде
 * какой рисунок. Из PDF берём страницы, на которых есть изображения (презентация, сохранённая
 * в PDF), и рендерим их как картинку. Всё в браузере, без сервера.
 */

/** Рисунок из материала: сама картинка и текст слайда рядом — по нему Claude поймёт, о чём она. */
export interface PictureDraft {
  id: string
  blob: Blob
  /** Текст слайда или страницы, где стоял рисунок (заголовок первым) */
  context: string
}

const MAX_PICTURES = 24
const MAX_SIDE = 1280
const MIN_SIDE = 160
const MIN_BYTES = 6_000
const RASTER = /\.(png|jpe?g|gif|webp|bmp)$/i

function decodeXml(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, '&')
}

/** Текст слайда: абзацы через « · », первым — заголовок. */
function slideText(xml: string): string {
  return xml
    .split('</a:p>')
    .map((p) => decodeXml([...p.matchAll(/<a:t(?:\s[^>]*)?>([^<]*)<\/a:t>/g)].map((m) => m[1]).join('')).trim())
    .filter(Boolean)
    .join(' · ')
    .slice(0, 400)
}

/** Уменьшить картинку до MAX_SIDE и сжать в JPEG; маленькие значки и полоски отбрасываем. */
async function normalize(blob: Blob): Promise<Blob | null> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(blob)
  } catch {
    return null
  }
  const { width, height } = bitmap
  if (Math.min(width, height) < MIN_SIDE || width / height > 6 || height / width > 6) {
    bitmap.close()
    return null
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  const g = canvas.getContext('2d')
  if (!g) return null
  // Прозрачный фон PNG — белым, иначе в JPEG он станет чёрным.
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, canvas.width, canvas.height)
  g.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.82))
}

const mimeOf = (path: string) => {
  const ext = path.split('.').pop()!.toLowerCase()
  return ext === 'jpg' ? 'image/jpeg' : `image/${ext}`
}

/** Рисунки .pptx по слайдам. Логотипы и фоны шаблона (стоят на 3+ слайдах) пропускаем. */
export async function picturesFromPptx(bytes: Uint8Array): Promise<PictureDraft[]> {
  const files = unzipSync(bytes, {
    filter: (f) => /^ppt\/slides\/(_rels\/)?slide\d+\.xml(\.rels)?$/.test(f.name) || /^ppt\/media\//.test(f.name),
  })
  const slides = Object.keys(files)
    .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]))

  const usage = new Map<string, number>()
  const perSlide: { media: string[]; text: string }[] = slides.map((name) => {
    const xml = strFromU8(files[name])
    const rels = files[name.replace('slides/', 'slides/_rels/') + '.rels']
    const targets = new Map<string, string>()
    if (rels) {
      for (const m of strFromU8(rels).matchAll(/<Relationship\b[^>]*>/g)) {
        const id = m[0].match(/Id="([^"]+)"/)?.[1]
        const target = m[0].match(/Target="([^"]+)"/)?.[1]
        if (id && target && /\/image"/.test(m[0])) targets.set(id, 'ppt/' + target.replace(/^\.\.\//, ''))
      }
    }
    // Только рисунки, которые реально стоят на слайде (blip r:embed).
    const media = [...new Set([...xml.matchAll(/r:embed="([^"]+)"/g)].map((m) => targets.get(m[1])).filter((p): p is string => !!p))]
    media.forEach((p) => usage.set(p, (usage.get(p) ?? 0) + 1))
    return { media, text: slideText(xml) }
  })

  const out: PictureDraft[] = []
  const taken = new Set<string>()
  for (const { media, text } of perSlide) {
    for (const path of media) {
      if (out.length >= MAX_PICTURES) return out
      const data = files[path]
      if (!data || taken.has(path) || !RASTER.test(path) || data.length < MIN_BYTES || (usage.get(path) ?? 0) >= 3) continue
      taken.add(path)
      const blob = await normalize(new Blob([data as BlobPart], { type: mimeOf(path) }))
      if (blob) out.push({ id: newId(), blob, context: text })
    }
  }
  return out
}

/**
 * Страницы PDF с рисунками. Берём «слайдовые» страницы: есть изображение и немного текста.
 * Сплошной текст учебника картинкой не нужен — его и так прочитает генератор.
 */
export async function picturesFromPdf(data: Uint8Array): Promise<PictureDraft[]> {
  const pdfjs = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const task = pdfjs.getDocument({ data })
  const out: PictureDraft[] = []
  try {
    const doc = await task.promise
    const IMAGE_OPS = new Set([pdfjs.OPS.paintImageXObject, pdfjs.OPS.paintInlineImageXObject, pdfjs.OPS.paintImageMaskXObject])
    for (let i = 1; i <= Math.min(doc.numPages, 60) && out.length < MAX_PICTURES; i++) {
      const page = await doc.getPage(i)
      const ops = await page.getOperatorList()
      if (!ops.fnArray.some((fn) => IMAGE_OPS.has(fn))) continue
      const text = (await page.getTextContent()).items
        .map((it) => ('str' in it ? it.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()
      if (text.length > 900) continue
      const base = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({ scale: Math.min(2, MAX_SIDE / Math.max(base.width, base.height)) })
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(viewport.width)
      canvas.height = Math.round(viewport.height)
      await page.render({ canvas, viewport }).promise
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.82))
      if (blob) out.push({ id: newId(), blob, context: text.slice(0, 400) })
    }
  } finally {
    await task.destroy()
  }
  return out
}
