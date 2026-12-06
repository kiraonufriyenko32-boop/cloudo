import { clozeAnswers } from './build'
import { blank, clip, extractTerms, seededShuffle, splitSentences, termIn, wordClass } from './text'
import type { ClozeTask, FullContent, QuizQuestion, SubtopicContent } from './types'

/**
 * Добор этапов урока из уже имеющегося материала подтемы.
 * Нужен для курсов, созданных до появления мини-теста и тренажёра,
 * и как страховка, если Gemini прислал неполный ответ.
 */
export function ensureFull(content: SubtopicContent, prefix: string): FullContent {
  const sentences = content.steps.flatMap((s) => splitSentences(s.tutor)).filter((s) => s.length >= 30 && s.length <= 260)
  const terms = extractTerms(sentences, 24)
  return {
    ...content,
    quiz: content.quiz && content.quiz.length >= 2 ? content.quiz : deriveQuiz(content, sentences, terms, prefix),
    practice: content.practice && content.practice.length >= 1 ? content.practice : deriveCloze(sentences, terms, prefix),
  }
}

/** Вопрос «какое слово пропущено» по предложению из материала. */
export function blankQuestion(sentence: string, term: string, terms: string[], id: string): QuizQuestion | null {
  const candidates = terms.filter((t) => t.toLowerCase() !== term.toLowerCase() && !sentence.includes(t))
  // Сначала слова той же «формы» (число к числу, прилагательное к прилагательному), потом остальные.
  const cls = wordClass(term)
  const same = seededShuffle(candidates.filter((t) => wordClass(t) === cls), id)
  const rest = seededShuffle(candidates.filter((t) => wordClass(t) !== cls), id)
  const distractors = [...same, ...rest].slice(0, 3)
  if (distractors.length < 3) return null
  return {
    id,
    q: `Какое слово пропущено: «${clip(blank(sentence, term, '___'), 200)}»`,
    options: [term, ...distractors],
    correct: 0,
    why: `В материале: «${clip(sentence, 220)}»`,
    trap: `Остальные слова тоже встречаются в теме, но в другом месте — например, «${distractors[0]}». Ищи то, что подходит по смыслу именно сюда.`,
  }
}

function deriveQuiz(content: SubtopicContent, sentences: string[], terms: string[], prefix: string): QuizQuestion[] {
  const out: QuizQuestion[] = []
  for (const s of sentences) {
    if (out.length >= 3) break
    const term = termIn(s, terms)
    if (!term) continue
    const q = blankQuestion(s, term, terms, `${prefix}#dq${out.length}`)
    if (q && !out.some((x) => x.options[0] === term)) out.push(q)
  }
  if (out.length >= 2) return out

  // Запасной путь: вопросы из флеш-карт, неверные варианты — ответы других карточек.
  const cards = content.cards
  return cards.slice(0, 3).map((card, i) => {
    const others = seededShuffle(cards.filter((c) => c.id !== card.id), card.id).slice(0, 3)
    const pad = ['Ни один из вариантов', 'Это не относится к теме', 'Зависит от учебника']
    const options = [clip(card.a, 120), ...others.map((o) => clip(o.a, 120))]
    while (options.length < 4) options.push(pad[options.length - 1])
    return {
      id: `${prefix}#cq${i}`,
      q: card.q,
      options,
      correct: 0,
      why: card.a,
      trap: 'Неверные варианты — ответы на соседние вопросы этой подтемы. Сверь, о чём именно спрашивают.',
    }
  })
}

function deriveCloze(sentences: string[], terms: string[], prefix: string): ClozeTask[] {
  const out: ClozeTask[] = []
  for (const s of sentences) {
    if (out.length >= 3) break
    const found = terms.filter((t) => s.includes(t)).slice(0, 2)
    if (found.length === 0) continue
    let text = s
    found.forEach((t) => (text = blank(text, t, `[[${t}]]`)))
    if (clozeAnswers(text).length === 0) continue
    const distractors = seededShuffle(terms.filter((t) => !found.includes(t) && !s.includes(t)), s).slice(0, 2)
    out.push({ id: `${prefix}#dc${out.length}`, text: clip(text, 300), distractors })
  }
  if (out.length > 0) return out
  return [
    {
      id: `${prefix}#dc0`,
      text: 'Чтобы закрепить подтему, сформулируй [[определение]], разберись в [[механизме]] и приведи [[пример]].',
      distractors: ['дату', 'цвет'],
    },
  ]
}
