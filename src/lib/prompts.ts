import { sanitizeContent } from './content/validate'
import type { SubtopicContent } from './content/types'

import type { OutlineItem } from './aiPrompts'

export * from './aiPrompts'

/** Ответ модели не подошёл (сломанный JSON, пусто, без схем). */
export class BadResponseError extends Error {
  constructor(message = 'bad-response') {
    super(message)
  }
}

/** Достать JSON из ответа модели (без ```-обёрток и пояснений вокруг). */
export function parseModelJSON(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*|\s*```$/g, '')
  const attempt = (raw: string): unknown => {
    try {
      return JSON.parse(raw)
    } catch {
      const start = raw.search(/[{[]/)
      const end = Math.max(raw.lastIndexOf('}'), raw.lastIndexOf(']'))
      if (start >= 0 && end > start) {
        try {
          return JSON.parse(raw.slice(start, end + 1))
        } catch {
          /* ниже — следующая попытка */
        }
      }
      return undefined
    }
  }
  const direct = attempt(t)
  if (direct !== undefined) return direct
  // Частая поломка: модель не экранировала кавычки и переносы внутри SVG. Чиним только сам SVG.
  const fixed = t.replace(/("svg"\s*:\s*")(<svg[\s\S]*?<\/svg>)(")/g, (_m, open: string, svg: string, close: string) => {
    const clean = svg
      .replace(/\\"/g, '"')
      .replace(/"/g, "'")
      .replace(/[\r\n\t]+/g, ' ')
    return open + clean + close
  })
  const repaired = fixed !== t ? attempt(fixed) : undefined
  if (repaired !== undefined) return repaired
  throw new BadResponseError()
}

export function parseOutline(value: unknown, count: number): OutlineItem[] {
  const list = (value as { subtopics?: unknown })?.subtopics
  if (!Array.isArray(list)) throw new BadResponseError()
  const out = list
    .map((x) => x as Record<string, unknown>)
    .map((x) => ({
      title: typeof x.title === 'string' ? x.title.replace(/\s+/g, ' ').trim().slice(0, 60) : '',
      focus: typeof x.focus === 'string' ? x.focus.replace(/\s+/g, ' ').trim().slice(0, 240) : '',
    }))
    .filter((x) => x.title)
    .slice(0, Math.max(count + 2, 3))
  if (out.length < 2) throw new BadResponseError()
  return out
}

/** Ответ модели (explanation, tip, keyFacts, svg) → внутренний формат урока + проверка. */
export function parseSubtopic(value: unknown, idPrefix: string): SubtopicContent {
  const raw = (value ?? {}) as Record<string, unknown>
  const steps = Array.isArray(raw.steps)
    ? raw.steps.map((st) => {
        const s = (st ?? {}) as Record<string, unknown>
        return {
          title: s.title,
          tutor: s.explanation ?? s.tutor,
          gossip: s.gossip ?? s.explanation,
          tutorNotes: s.keyFacts ?? s.tutorNotes,
          gossipNotes: s.keyFacts ?? s.gossipNotes,
          tip: s.tip,
          // Модель нумерует картинки с 1, у нас — индекс с 0.
          picture: typeof s.image === 'number' ? s.image - 1 : undefined,
        }
      })
    : []
  const content = sanitizeContent({ ...raw, steps }, idPrefix)
  if (!content) throw new BadResponseError()
  return content
}

