import { C, R, T, step } from './build'
import { blankQuestion } from './derive'
import { chainScheme, definitionScheme, mindMapScheme, type SchemeItem } from './demoSvg'
import { blank, extractTerms, isHeading, seededShuffle, sentenceSubject, splitSentences, termIn, words, wrapWords } from './text'
import type { BoardStep, ClozeTask, Flashcard, FullContent, QuizQuestion, Shape } from './types'

/**
 * Демо-генератор «з конспекту»: будує маршрут суворо за текстом учня, без нейромережі.
 * Підтеми — за заголовками (якщо є) або рівними смисловими частинами. На слайдах — тільки
 * цілі речення з конспекту, без обрізання; на дошці — багатоелементна SVG-схема (визначення,
 * карта думок або ланцюжок понять). Картки — «термін → повне визначення»; тест і «Збери думку» —
 * з ключових термінів (пропуски лишаються тільки в практиці).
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

/** Чи вистачить тексту, щоб чесно зібрати курс. */
export function notesUsable(text: string): boolean {
  const sentences = splitSentences(text).filter((s) => !isHeading(s) && s.length >= 25)
  return text.trim().length >= NOTES_MIN_CHARS && sentences.length >= 4 && extractTerms(sentences).length >= 6
}

function sections(text: string, count: number): Section[] {
  const lines = text
    .replace(/\r/g, '')
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean)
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

  // Заголовки є і розділів розумно багато — беремо їх як підтеми.
  const usable = byHeading.filter((s) => s.sentences.length >= 1)
  if (usable.filter((s) => s.heading).length >= 2) return usable.slice(0, 8)

  // Інакше ділимо текст на рівні смислові частини.
  const all = usable.flatMap((s) => s.sentences)
  const n = Math.max(2, Math.min(count, Math.floor(all.length / 2)))
  const size = Math.ceil(all.length / n)
  const out: Section[] = []
  for (let i = 0; i < all.length; i += size) out.push({ heading: null, sentences: all.slice(i, i + size) })
  // Занадто короткий хвіст приєднуємо до попередньої частини.
  if (out.length > 2 && out[out.length - 1].sentences.length === 1) {
    out[out.length - 2].sentences.push(...out.pop()!.sentences)
  }
  return out
}

/** Визначення «X — це …» / «X називають …»: повертає термін X і пояснення. */
function definition(sentence: string): { term: string; meaning: string } | null {
  const m =
    sentence.match(/^([^—–:]{3,60}?)\s+[—–]\s+(?:це\s+|это\s+)?(.{8,})$/) ??
    sentence.match(/^(.{3,60}?)\s+(?:називають|називається|є|являє собою|называют|называется|является)\s+(.{8,})$/)
  return m ? { term: m[1].trim(), meaning: m[2].replace(/[.;]+$/, '').trim() } : null
}

function titleFor(section: Section, index: number): string {
  if (section.heading) return section.heading
  const def = definition(section.sentences[0] ?? '')
  return def ? capitalize(def.term) : (itemsOf(section.sentences)[0]?.term ?? `Частина ${index + 1}`)
}

const capitalize = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s)
const lowerFirst = (s: string) => (s && /^[А-ЯЁҐЄІЇA-Z][а-яёґєіїa-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s)

const GOSSIP_OPEN = ['Коротше, дивись: ', 'Слухай, тут усе просто: ', 'Окей, головне: ']
const GOSSIP_CLOSE = ['От і вся магія.', 'Запам’ятовуємо і йдемо далі.', 'Звучить серйозно, але насправді все просто.']
const STEP_TITLES = ['Головна думка', 'Розбираємо деталі', 'Що ще важливо', 'Що запам’ятати', 'Підсумок']

/**
 * Дошка в демо-режимі: картка з назвою слайда (цілими словами) і крапки «слайд k з n».
 * Жодних вирваних із тексту слів у квадратиках — тільки те, що дійсно є назвою.
 */
function boardFor(title: string, k: number, total: number, topic: string): Shape[] {
  const lines = wrapWords(title, 20)
  const shown = lines.length <= 3 ? lines : wrapWords(topic, 20).slice(0, 3)
  const out: Shape[] = [R(40, 22, 320, 156, 'sky', true, 18)]
  const top = 100 - ((shown.length - 1) * 30) / 2 + 7
  shown.forEach((line, i) => out.push(T(200, top + i * 30, line, 'ink')))
  if (total > 1) {
    const gap = 34
    const x0 = 200 - ((total - 1) * gap) / 2
    for (let i = 0; i < total; i++) {
      out.push(C(x0 + i * gap, 214, i === k ? 10 : 7, i === k ? 'deep' : 'sky', i <= k))
    }
  }
  return out
}

/** 2–3 закінчених факти на поля: цілі короткі речення, спершу визначення і речення з числами. */
function keyFacts(chunk: string[], fallback: string[]): string[] {
  const score = (s: string) => (definition(s) ? 3 : 0) + (/\d/.test(s) ? 2 : 0) - s.length / 100
  const pick = (list: string[]) =>
    [...list]
      .filter((s) => s.length <= 130)
      .sort((a, b) => score(b) - score(a))
      .slice(0, 3)
  const own = pick(chunk)
  if (own.length >= 2) return own
  const more = [...own, ...pick(fallback.filter((s) => !own.includes(s)))].slice(0, 2)
  if (more.length) return more
  // Усі речення довгі — беремо найкоротше ціле речення, але не обрізаємо його.
  const shortest = [...chunk].sort((a, b) => a.length - b.length)[0]
  return shortest && shortest.length <= 220 ? [shortest] : []
}

/** Поняття в називному відмінку: терміни з визначень і підмети речень («Хлорофіл», «Темнова фаза»). */
function itemsOf(sentences: string[]): SchemeItem[] {
  const out: SchemeItem[] = []
  const seen = new Set<string>()
  for (const s of sentences) {
    const def = definition(s)
    const term = def?.term ?? sentenceSubject(s)
    if (!term || term.length > 40 || seen.has(term.toLowerCase())) continue
    seen.add(term.toLowerCase())
    const rest = def
      ? def.meaning
      : s
          .slice(s.indexOf(term) + term.length)
          .replace(/^[\s,—–-]+/, '')
          .replace(/[.;]+$/, '')
    out.push({ term: capitalize(term), note: rest ? rest : undefined })
  }
  return out
}

/** Поняття слайда в порядку появи; якщо їх замало — добираємо з усього розділу. */
function chunkItems(chunk: string[], section: SchemeItem[], course: SchemeItem[]): SchemeItem[] {
  const own = itemsOf(chunk)
  if (own.length >= 2) return own.slice(0, 4)
  const seen = new Set(own.map((t) => t.term.toLowerCase()))
  const fresh = (list: SchemeItem[]) =>
    list.filter((t) => !seen.has(t.term.toLowerCase()) && (seen.add(t.term.toLowerCase()), true))
  const more = [...own, ...fresh(section)]
  return (more.length >= 2 ? more : [...more, ...fresh(course)]).slice(0, 4)
}

/** Схема слайда: визначення → «термін → пояснення», інакше ланцюжок понять або карта думок. */
function schemeFor(chunk: string[], title: string, items: SchemeItem[], k: number): string | null {
  const def = definition(chunk[0] ?? '')
  const terms = items.map((t) => t.term)
  if (def) {
    const svg = definitionScheme(def.term, def.meaning, terms)
    if (svg) return svg
  }
  return k % 2 === 1
    ? (chainScheme(title, items) ?? mindMapScheme(title, terms))
    : (mindMapScheme(title, terms) ?? chainScheme(title, items))
}

/** Підказка «від руки» — не повтор абзацу, а коротка шпаргалка з ключових слів. */
function tipFor(terms: string[], k: number): string | undefined {
  const list = terms.slice(0, 3).map(capitalize)
  if (list.length < 2) return undefined
  return k % 2 === 0 ? `Ключові слова слайда: ${list.join(', ')}.` : `Поняття по черзі: ${list.join(' → ')}.`
}

function stepsFor(sec: Section, title: string, topic: string, i: number, courseItems: SchemeItem[]): BoardStep[] {
  const sectionItems = itemsOf(sec.sentences)
  const n = sec.sentences.length
  // 2–4 цілі речення на слайд; щонайменше 2 слайди, якщо речень хоча б два.
  const slides = Math.min(5, Math.max(n >= 2 ? 2 : 1, Math.ceil(n / 3)))
  const per = Math.ceil(n / slides)
  const chunks: string[][] = []
  for (let k = 0; k < n; k += per) chunks.push(sec.sentences.slice(k, k + per))

  const make = (stepTitle: string, chunk: string[], k: number, total: number, gossipText: string): BoardStep => {
    const text = chunk.join(' ')
    const items = chunkItems(chunk, sectionItems, courseItems)
    const svg = schemeFor(chunk, title, items, k)
    const tip = tipFor(
      items.map((t) => t.term),
      k,
    )
    const base = step(stepTitle, text, gossipText, [], [], svg ? [] : boardFor(k === 0 ? title : stepTitle, k, total, topic))
    return { ...base, ...(svg ? { svg } : {}), ...(tip ? { tip } : {}) }
  }

  const steps = chunks.map((chunk, k) => {
    const def = definition(chunk[0])
    const stepTitle = k === 0 ? STEP_TITLES[0] : def ? capitalize(def.term) : STEP_TITLES[Math.min(k, STEP_TITLES.length - 1)]
    const text = chunk.join(' ')
    return make(
      stepTitle,
      chunk,
      k,
      Math.max(2, chunks.length),
      `${GOSSIP_OPEN[k % 3]}${lowerFirst(text)} ${GOSSIP_CLOSE[(i + k) % 3]}`,
    )
  })
  // На дошці завжди щонайменше 2 слайди: короткий розділ отримує слайд-підсумок із ключовими фактами.
  if (steps.length === 1) {
    const facts = keyFacts(sec.sentences, sec.sentences)
    const chunk = facts.length ? facts : sec.sentences.slice(0, 2)
    steps.push(make('Що запам’ятати', chunk, 1, 2, `Коротше, запам’ятовуємо ось що: ${lowerFirst(chunk.join(' '))}`))
  }
  return steps
}

/** Картки «термін → повне визначення»: спереду поняття або питання, ззаду — ціле речення з матеріалу. */
function cardsFor(sentences: string[], prefix: string, taken = new Set<string>()): Flashcard[] {
  const out: Flashcard[] = []
  const push = (key: string, q: string, a: string) => {
    if (taken.has(key)) return
    taken.add(key)
    out.push({ id: `${prefix}#k${out.length}`, q, a })
  }
  for (const s of sentences) {
    if (out.length >= 5) break
    const def = definition(s)
    if (def) {
      push(def.term.toLowerCase(), `Що таке ${lowerFirst(def.term)}?`, `${capitalize(def.term)} — це ${def.meaning}.`)
      continue
    }
    const subject = sentenceSubject(s)
    if (subject && s.length <= 260) push(subject.toLowerCase(), capitalize(subject), s)
  }
  return out
}

function quizFor(sentences: string[], localTerms: string[], allTerms: string[], prefix: string): QuizQuestion[] {
  const pool = [...new Set([...localTerms, ...allTerms])]
  const out: QuizQuestion[] = []
  for (const s of seededShuffle(sentences, prefix)) {
    if (out.length >= 4) break
    if (s.length > 260) continue
    const term = termIn(s, localTerms)
    if (!term || out.some((q) => q.options[0] === term)) continue
    const q = blankQuestion(s, term, pool, `${prefix}#q${out.length}`)
    if (q) out.push({ ...q, why: `У твоєму конспекті: «${s}»` })
  }
  return out
}

function clozeFor(sentences: string[], localTerms: string[], allTerms: string[], prefix: string): ClozeTask[] {
  const out: ClozeTask[] = []
  for (const s of sentences) {
    if (out.length >= 3) break
    if (s.length > 240) continue
    // У короткому реченні — один пропуск, у довгому — до двох.
    const found = localTerms.filter((t) => words(s).includes(t)).slice(0, s.length < 70 ? 1 : 2)
    if (found.length === 0) continue
    let text = s
    found.forEach((t) => (text = blank(text, t, `[[${t}]]`)))
    const distractors = seededShuffle(
      allTerms.filter((t) => !found.includes(t) && !s.includes(t)),
      s,
    ).slice(0, 2)
    out.push({ id: `${prefix}#c${out.length}`, text, distractors })
  }
  return out
}

/** Побудувати підтеми з конспекту. Повертає null, якщо тексту недостатньо. */
export function courseFromNotes(text: string, count: number, prefix: string, topic = ''): NotesSubtopic[] | null {
  if (!notesUsable(text)) return null
  const secs = sections(text.slice(0, NOTES_MAX_CHARS), count)
  const allSentences = secs.flatMap((s) => s.sentences)
  const allTerms = extractTerms(allSentences, 40)
  const courseItems = itemsOf(allSentences)

  const result: NotesSubtopic[] = []
  secs.forEach((sec, i) => {
    const local = extractTerms(sec.sentences, 12)
    const terms = local.length >= 3 ? local : [...new Set([...local, ...allTerms])].slice(0, 12)
    const title = titleFor(sec, i)
    const p = `${prefix}-${i}`
    const steps = stepsFor(sec, title, topic || title, i, courseItems)

    const taken = new Set<string>()
    let cards = cardsFor(sec.sentences, p, taken)
    if (cards.length < 3) cards = [...cards, ...cardsFor(allSentences, `${p}g`, taken)].slice(0, 5)
    const quiz = quizFor(sec.sentences, terms, allTerms, p)
    const practice = clozeFor(sec.sentences, terms, allTerms, p)

    if (steps.length >= 1 && cards.length >= 3) {
      result.push({
        title,
        content: {
          steps,
          cards,
          quiz: quiz.length >= 2 ? quiz : quizFor(allSentences, allTerms, allTerms, `${p}g`),
          practice: practice.length >= 1 ? practice : clozeFor(allSentences, allTerms, allTerms, `${p}g`),
        },
      })
    }
  })
  return result.length >= 2 && result.every((r) => r.content.quiz.length >= 2 && r.content.practice.length >= 1) ? result : null
}
