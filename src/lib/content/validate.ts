import { definitionScheme } from './demoSvg'
import { clozeAnswers } from './build'
import { sanitizeSvg } from './svg'
import { splitSentences, tidy, wholeSentences } from './text'
import {
  BOARD_H,
  BOARD_W,
  type BoardStep,
  type ClozeTask,
  type Flashcard,
  type QuizQuestion,
  type Shape,
  type ShapeColor,
  type ShapeKind,
  type SubtopicContent,
} from './types'

/**
 * Проверка и «санитайзинг» контента урока. Одни и те же правила для localStorage и для ответа Gemini:
 * всё, что не прошло проверку, отбрасывается, числа зажимаются в границы холста.
 * Учебный текст никогда не обрывается на середине: длинный текст укорачивается только целыми
 * предложениями, а слишком длинная подпись или заметка отбрасывается целиком.
 */

const KINDS = new Set<ShapeKind>(['circle', 'ellipse', 'rect', 'line', 'arrow', 'curve', 'arc', 'text', 'dot'])
const COLORS = new Set<ShapeColor>(['sky', 'deep', 'ink', 'muted', 'coral', 'mint', 'amber'])

type Raw = Record<string, unknown>

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
const str = (v: unknown, max: number): string | undefined => {
  if (typeof v !== 'string') return undefined
  const s = tidy(v.replace(/\s+/g, ' ').trim())
  return s ? s.slice(0, max) : undefined
}
/** Строка целиком или undefined, если она длиннее max (без обрезания). */
const whole = (v: unknown, max: number): string | undefined => {
  const s = str(v, Infinity)
  return s && s.length <= max ? s : undefined
}
/** Длинный учебный текст: укорачивается только целыми предложениями. */
const prose = (v: unknown, max: number): string | undefined => {
  const s = str(v, Infinity)
  return s ? wholeSentences(s, max) : undefined
}
const strList = (v: unknown, maxItems: number, maxLen: number): string[] =>
  Array.isArray(v)
    ? v
        .map((x) => whole(x, maxLen))
        .filter((x): x is string => !!x)
        .slice(0, maxItems)
    : []

export function sanitizeShape(v: unknown): Shape | null {
  if (!v || typeof v !== 'object') return null
  const s = v as Raw
  const kind = s.kind as ShapeKind
  if (!KINDS.has(kind)) return null
  const x = num(s.x)
  const y = num(s.y)
  if (x === undefined || y === undefined) return null

  const out: Shape = { kind, x: clamp(x, 0, BOARD_W), y: clamp(y, 0, BOARD_H) }
  const x2 = num(s.x2)
  const y2 = num(s.y2)
  const w = num(s.w)
  const h = num(s.h)
  const r = num(s.r)
  if (x2 !== undefined) out.x2 = clamp(x2, 0, BOARD_W)
  if (y2 !== undefined) out.y2 = clamp(y2, 0, BOARD_H)
  if (w !== undefined) out.w = clamp(Math.abs(w), 1, BOARD_W)
  if (h !== undefined) out.h = clamp(Math.abs(h), 1, BOARD_H)
  if (r !== undefined) out.r = clamp(r, -160, 160)
  if (COLORS.has(s.color as ShapeColor)) out.color = s.color as ShapeColor
  if (s.fill === true) out.fill = true

  switch (kind) {
    case 'circle':
      if (out.r === undefined || out.r <= 0) return null
      break
    case 'ellipse':
    case 'rect':
      if (out.w === undefined || out.h === undefined) return null
      break
    case 'line':
    case 'arrow':
    case 'curve':
    case 'arc':
      if (out.x2 === undefined || out.y2 === undefined) return null
      break
    case 'text': {
      const text = whole(s.text, 40)
      if (!text) return null
      out.text = text
      break
    }
  }
  return out
}

/** Запасная схема слайда из его же текста: заголовок → первое предложение объяснения. */
function fallbackScheme(title: string, tutor: string, notes: string[]): string | undefined {
  const first = splitSentences(tutor)[0] ?? tutor
  const short = [first, ...notes].find((x) => x.length <= 220)
  return (short ? definitionScheme(title, short.replace(/[.;]+$/, ''), [], '') : null) ?? undefined
}

function sanitizeStep(v: unknown): BoardStep | null {
  if (!v || typeof v !== 'object') return null
  const s = v as Raw
  const title = whole(s.title, 90)
  const tutor = prose(s.tutor, 1400)
  if (!title || !tutor) return null
  const gossip = prose(s.gossip, 1400) || tutor
  const shapes = Array.isArray(s.shapes)
    ? s.shapes
        .map(sanitizeShape)
        .filter((x): x is Shape => x !== null)
        .slice(0, 18)
    : []
  const tutorNotes = strList(s.tutorNotes, 3, 160)
  // Схема модели сломалась или её нет — собираем аккуратную схему сами: «заголовок → суть слайда».
  const svg = sanitizeSvg(s.svg) ?? (shapes.length < 3 ? fallbackScheme(title, tutor, tutorNotes) : undefined)
  // Слайд без схемы не нужен: ни пустой доски, ни одинокой коробки.
  if (!svg && shapes.length < 3) return null
  const tip = prose(s.tip, 400)
  return {
    title,
    tutor,
    gossip,
    tutorNotes,
    gossipNotes: strList(s.gossipNotes, 3, 160),
    shapes: svg ? [] : shapes,
    ...(svg ? { svg } : {}),
    // Лайфхак не должен повторять объяснение.
    ...(tip && !tutor.includes(tip) ? { tip } : {}),
  }
}

function sanitizeCard(v: unknown, i: number, idPrefix: string): Flashcard | null {
  if (!v || typeof v !== 'object') return null
  const c = v as Raw
  const q = whole(c.q, 320)
  const a = prose(c.a, 600)
  if (!q || !a) return null
  const id = typeof c.id === 'string' && c.id ? c.id.slice(0, 80) : `${idPrefix}#${i}`
  return { id, q, a }
}

function sanitizeQuiz(v: unknown, i: number, idPrefix: string): QuizQuestion | null {
  if (!v || typeof v !== 'object') return null
  const c = v as Raw
  const q = whole(c.q, 400)
  const why = prose(c.why, 600)
  const trap = prose(c.trap, 600) ?? 'Перечитай запитання: у неправильних варіантах схована схожа, але інша думка.'
  const options = Array.isArray(c.options) ? c.options.map((o) => whole(o, 200)) : []
  const correct = num(c.correct)
  if (!q || !why || options.length !== 4 || options.some((o) => !o) || correct === undefined) return null
  const idx = Math.round(correct)
  if (idx < 0 || idx > 3 || new Set(options.map((o) => o!.toLowerCase())).size !== 4) return null
  const id = typeof c.id === 'string' && c.id ? c.id.slice(0, 80) : `${idPrefix}#q${i}`
  return { id, q, options: options as string[], correct: idx, why, trap }
}

function sanitizeCloze(v: unknown, i: number, idPrefix: string): ClozeTask | null {
  if (!v || typeof v !== 'object') return null
  const c = v as Raw
  const text = whole(c.text, 420) ?? ''
  const answers = clozeAnswers(text)
  if (answers.length < 1 || answers.length > 3 || answers.some((a) => !a || a.length > 40)) return null
  const lower = new Set(answers.map((a) => a.toLowerCase()))
  const distractors = strList(c.distractors, 4, 40).filter((d) => !lower.has(d.toLowerCase()))
  const id = typeof c.id === 'string' && c.id ? c.id.slice(0, 80) : `${idPrefix}#c${i}`
  return { id, text, distractors }
}

/** null — если контент непригоден (нет хотя бы 2 шагов доски и 3 карточек). */
export function sanitizeContent(v: unknown, idPrefix: string): SubtopicContent | null {
  if (!v || typeof v !== 'object') return null
  const c = v as Raw
  const steps = Array.isArray(c.steps)
    ? c.steps
        .map(sanitizeStep)
        .filter((x): x is BoardStep => x !== null)
        .slice(0, 6)
    : []
  const cards = Array.isArray(c.cards)
    ? c.cards
        .map((x, i) => sanitizeCard(x, i, idPrefix))
        .filter((x): x is Flashcard => x !== null)
        .slice(0, 10)
    : []
  if (steps.length < 2 || cards.length < 3) return null
  const out: SubtopicContent = { steps, cards }
  const quiz = Array.isArray(c.quiz)
    ? c.quiz
        .map((x, i) => sanitizeQuiz(x, i, idPrefix))
        .filter((x): x is QuizQuestion => x !== null)
        .slice(0, 7)
    : []
  const practice = Array.isArray(c.practice)
    ? c.practice
        .map((x, i) => sanitizeCloze(x, i, idPrefix))
        .filter((x): x is ClozeTask => x !== null)
        .slice(0, 4)
    : []
  // Неполные этапы не сохраняем — их аккуратно доберёт ensureFull из материала подтемы.
  if (quiz.length >= 2) out.quiz = quiz
  if (practice.length >= 1) out.practice = practice
  return out
}
