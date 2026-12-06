import { A, C, E, R, T, step } from './build'
import { blankQuestion } from './derive'
import { blank, clip, extractTerms, isHeading, seededShuffle, splitSentences, termIn, words } from './text'
import type { ClozeTask, Flashcard, FullContent, QuizQuestion, Shape } from './types'

/**
 * Демо-генератор «из конспекта»: строит маршрут строго по тексту пользователя, без нейросети.
 * Подтемы — по заголовкам (если есть) или равными смысловыми кусками; объяснения — предложения
 * самого конспекта; карточки — из определений; тест и «Собери мысль» — из ключевых терминов.
 */

export interface NotesSubtopic {
  title: string
  content: FullContent
}

export const NOTES_MIN_CHARS = 200
export const NOTES_MAX_CHARS = 12000

interface Section {
  heading: string | null
  sentences: string[]
}

/** Хватит ли текста, чтобы честно собрать курс. */
export function notesUsable(text: string): boolean {
  const sentences = splitSentences(text).filter((s) => !isHeading(s) && s.length >= 25)
  return text.trim().length >= NOTES_MIN_CHARS && sentences.length >= 4 && extractTerms(sentences).length >= 6
}

function sections(text: string, count: number): Section[] {
  const lines = text.replace(/\r/g, '').split(/\n+/).map((l) => l.trim()).filter(Boolean)
  const byHeading: Section[] = []
  let current: Section = { heading: null, sentences: [] }
  for (const line of lines) {
    if (isHeading(line)) {
      if (current.sentences.length) byHeading.push(current)
      current = { heading: line.replace(/^[#\d.)\s-]+/, '').trim() || line, sentences: [] }
    } else {
      current.sentences.push(...splitSentences(line).filter((s) => s.length >= 20))
    }
  }
  if (current.sentences.length) byHeading.push(current)

  // Заголовки есть и разделов разумно много — берём их как подтемы.
  const usable = byHeading.filter((s) => s.sentences.length >= 1)
  if (usable.filter((s) => s.heading).length >= 2) return usable.slice(0, 8)

  // Иначе режем текст на равные смысловые куски.
  const all = usable.flatMap((s) => s.sentences)
  const n = Math.max(2, Math.min(count, Math.floor(all.length / 2)))
  const size = Math.ceil(all.length / n)
  const out: Section[] = []
  for (let i = 0; i < all.length; i += size) out.push({ heading: null, sentences: all.slice(i, i + size) })
  // Слишком короткий хвост присоединяем к предыдущему куску.
  if (out.length > 2 && out[out.length - 1].sentences.length === 1) {
    out[out.length - 2].sentences.push(...out.pop()!.sentences)
  }
  return out
}

function titleFor(section: Section, terms: string[], index: number): string {
  if (section.heading) return clip(section.heading, 40)
  const first = section.sentences[0] ?? ''
  // Определение «X — это …» даёт лучший заголовок: X.
  const def = first.match(/^([^—–:,]{3,40}?)\s+[—–]\s+/)
  if (def) return capitalize(def[1].trim())
  const term = termIn(first, terms)
  if (term) return capitalize(term)
  const head = words(first).slice(0, 3).join(' ')
  return head ? capitalize(head) : `Часть ${index + 1}`
}

const capitalize = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s)
const lowerFirst = (s: string) => (s && /^[А-ЯЁA-Z][а-яёa-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s)

const GOSSIP_OPEN = ['Короче, смотри: ', 'Слушай, тут всё просто: ', 'Окей, главное: ']
const GOSSIP_CLOSE = ['Вот и вся магия.', 'Запоминаем и идём дальше.', 'Звучит серьёзно, но по сути это просто.']
const STEP_TITLES = ['Главная мысль', 'Разберём детали', 'Что запомнить']

/** Схема шага из реальных терминов конспекта: карта, цепочка или чек-лист. */
function shapesFor(kind: number, center: string, terms: string[]): Shape[] {
  const t = terms.map((x) => clip(x, 16))
  if (kind === 0) {
    const out: Shape[] = [E(200, 130, 92, 38, 'deep', true), T(200, 136, clip(center, 16), 'ink')]
    const spots: [number, number, number, number][] = [
      [150, 100, 100, 62], [250, 100, 300, 62], [200, 170, 200, 212],
    ]
    const labels: [number, number][] = [[80, 50], [320, 50], [200, 240]]
    t.slice(0, 3).forEach((term, i) => {
      out.push(A(...spots[i], 'sky'), T(labels[i][0], labels[i][1], term, 'deep'))
    })
    return out
  }
  if (kind === 1) {
    const out: Shape[] = []
    const xs = [12, 150, 288]
    const colors = ['sky', 'mint', 'amber'] as const
    t.slice(0, 3).forEach((term, i) => {
      out.push(R(xs[i], 96, i === 2 ? 102 : 112, 64, colors[i], true, 14), T(xs[i] + (i === 2 ? 51 : 56), 133, term, 'ink'))
      if (i < 2 && t[i + 1]) out.push(A(xs[i] + 115, 128, xs[i + 1] - 3, 128, 'deep'))
    })
    return out
  }
  const out: Shape[] = []
  t.slice(0, 3).forEach((term, i) => {
    const y = 50 + i * 80
    out.push(C(60, y, 22, 'sky', true), T(60, y + 7, String(i + 1), 'deep'), T(225, y + 7, term, 'ink'))
    if (i < 2 && t[i + 1]) out.push(A(60, y + 24, 60, y + 54, 'muted'))
  })
  return out
}

function cardsFor(sentences: string[], terms: string[], prefix: string): Flashcard[] {
  const out: Flashcard[] = []
  for (const s of sentences) {
    if (out.length >= 5) break
    const def =
      s.match(/^([^—–:]{3,60}?)\s+[—–]\s+(?:это\s+)?(.{8,})$/) ??
      s.match(/^(.{3,60}?)\s+(?:называют|называется|является|представляет собой)\s+(.{8,})$/)
    if (def) {
      out.push({ id: `${prefix}#k${out.length}`, q: `Что такое ${lowerFirst(def[1].trim())}?`, a: capitalize(def[2].replace(/[.;]+$/, '')) + '.' })
      continue
    }
    const term = termIn(s, terms)
    if (term && s.length <= 220) {
      out.push({ id: `${prefix}#k${out.length}`, q: `Вставь пропущенное: «${blank(s, term, '…')}»`, a: `${term}. Полностью: «${s}»` })
    }
  }
  return out
}

function quizFor(sentences: string[], localTerms: string[], allTerms: string[], prefix: string): QuizQuestion[] {
  const pool = [...new Set([...localTerms, ...allTerms])]
  const out: QuizQuestion[] = []
  for (const s of seededShuffle(sentences, prefix)) {
    if (out.length >= 4) break
    const term = termIn(s, localTerms)
    if (!term || out.some((q) => q.options[0] === term)) continue
    const q = blankQuestion(s, term, pool, `${prefix}#q${out.length}`)
    if (q) out.push({ ...q, why: `В твоём конспекте: «${clip(s, 220)}»` })
  }
  return out
}

function clozeFor(sentences: string[], localTerms: string[], allTerms: string[], prefix: string): ClozeTask[] {
  const out: ClozeTask[] = []
  for (const s of sentences) {
    if (out.length >= 3) break
    if (s.length > 240) continue
    // В коротком предложении — один пропуск, в длинном — до двух.
    const found = localTerms.filter((t) => words(s).includes(t)).slice(0, s.length < 70 ? 1 : 2)
    if (found.length === 0) continue
    let text = s
    found.forEach((t) => (text = blank(text, t, `[[${t}]]`)))
    const distractors = seededShuffle(allTerms.filter((t) => !found.includes(t) && !s.includes(t)), s).slice(0, 2)
    out.push({ id: `${prefix}#c${out.length}`, text, distractors })
  }
  return out
}

/** Построить подтемы из конспекта. Возвращает null, если текста недостаточно. */
export function courseFromNotes(text: string, count: number, prefix: string): NotesSubtopic[] | null {
  if (!notesUsable(text)) return null
  const secs = sections(text.slice(0, NOTES_MAX_CHARS), count)
  const allSentences = secs.flatMap((s) => s.sentences)
  const allTerms = extractTerms(allSentences, 40)

  const result: NotesSubtopic[] = []
  secs.forEach((sec, i) => {
    const local = extractTerms(sec.sentences, 12)
    const terms = local.length >= 3 ? local : [...new Set([...local, ...allTerms])].slice(0, 12)
    const title = titleFor(sec, terms, i)
    const p = `${prefix}-${i}`

    // До 3 шагов доски: предложения раздела делятся поровну, пустых шагов не бывает.
    const per = Math.ceil(sec.sentences.length / Math.min(3, sec.sentences.length))
    const chunks: string[][] = []
    for (let k = 0; k < sec.sentences.length; k += per) chunks.push(sec.sentences.slice(k, k + per))
    const steps = chunks.map((chunk, k) => {
      const tutor = clip(chunk.join(' '), 700)
      const gossip = clip(`${GOSSIP_OPEN[k % 3]}${lowerFirst(chunk.join(' '))} ${GOSSIP_CLOSE[(i + k) % 3]}`, 760)
      const stepTerms = extractTerms(chunk, 4)
      const shown = (stepTerms.length >= 2 ? stepTerms : terms).slice(0, 3)
      return step(
        STEP_TITLES[k],
        tutor,
        gossip,
        shown.slice(0, 2).map((t) => `ключевое: ${t}`),
        shown.slice(0, 2).map((t) => `запомни слово «${t}»`),
        shapesFor(k, title, shown),
      )
    })

    let cards = cardsFor(sec.sentences, terms, p)
    if (cards.length < 3) cards = [...cards, ...cardsFor(allSentences, allTerms, `${p}g`)].slice(0, 5)
    const quiz = quizFor(sec.sentences, terms, allTerms, p)
    const practice = clozeFor(sec.sentences, terms, allTerms, p)

    if (steps.length >= 1 && cards.length >= 3) {
      result.push({
        title,
        content: {
          steps: steps.length >= 2 ? steps : [...steps, { ...steps[0], title: STEP_TITLES[2] }],
          cards,
          quiz: quiz.length >= 2 ? quiz : quizFor(allSentences, allTerms, allTerms, `${p}g`),
          practice: practice.length >= 1 ? practice : clozeFor(allSentences, allTerms, allTerms, `${p}g`),
        },
      })
    }
  })
  return result.length >= 2 && result.every((r) => r.content.quiz.length >= 2 && r.content.practice.length >= 1) ? result : null
}
