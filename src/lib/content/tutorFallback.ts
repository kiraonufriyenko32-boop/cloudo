import { contentStems, firstSentence, overlap, splitSentences } from './text'
import type { FullContent, Tone } from './types'

/**
 * Ответы «репетитора» без Gemini: ищем в материале урока (доска, карточки, тест)
 * предложения, которые лучше всего отвечают на вопрос, и подаём их в выбранном тоне.
 * Ничего не выдумываем — только то, что уже есть в подтеме.
 */

const OPEN: Record<Tone, string[]> = {
  tutor: ['Хороший вопрос. ', 'Смотри: ', 'Давай разберём. '],
  gossip: ['Окей, слушай: ', 'Короче, ', 'Так, внимание: '],
}

const pick = <T,>(list: T[], n: number) => list[n % list.length]

/** «Объясни ещё проще»: с каждым нажатием — следующая, более короткая и бытовая подача. */
export function simplerAnswer(content: FullContent, stepIndex: number, tone: Tone, level: number): string {
  const step = content.steps[stepIndex]
  const own = splitSentences(tone === 'gossip' ? step.gossip : step.tutor)
  const notes = tone === 'gossip' ? step.gossipNotes : step.tutorNotes
  const sentence = own[level % Math.max(1, own.length)] ?? firstSentence(step.tutor)
  const card = content.cards[level % content.cards.length]

  if (tone === 'gossip') {
    if (level === 0) return `Окей, ещё проще: ${sentence}${notes[0] ? ` Короче: ${notes[0]}.` : ''}`
    if (level === 1) return `Совсем на пальцах: ${firstSentence(step.tutor)} Если коротко — это и есть «${step.title}».`
    return `Давай так: представь, что подруга спрашивает тебя «${card.q}». Ты отвечаешь: «${card.a}» Вот и всё, что нужно запомнить.`
  }
  if (level === 0) return `Совсем просто: ${sentence}${notes.length ? ` Запомни: ${notes.join('; ')}.` : ''}`
  if (level === 1) return `Одной фразой: ${firstSentence(step.tutor)}`
  return `Проверим на примере. Вопрос: «${card.q}» Ответ: ${card.a}`
}

/** Ответ на свободный вопрос по материалу подтемы. */
export function answerFromMaterial(content: FullContent, stepIndex: number, tone: Tone, question: string, turn: number): string {
  const q = contentStems(question)
  const step = content.steps[stepIndex]

  // Источники: сначала текущий слайд, затем остальные шаги, карточки и объяснения теста.
  const pool: { text: string; weight: number }[] = [
    ...splitSentences(step.tutor).map((text) => ({ text, weight: 1.5 })),
    ...content.steps.flatMap((s, i) => (i === stepIndex ? [] : splitSentences(s.tutor).map((text) => ({ text, weight: 1 })))),
    ...content.cards.map((c) => ({ text: `${c.q.replace(/[?:]$/, '')} — ${c.a}`, weight: 1.2 })),
    ...content.quiz.map((x) => ({ text: x.why, weight: 1 })),
  ]

  const ranked = pool
    .map((p) => ({ ...p, score: overlap(q, p.text) * p.weight }))
    .filter((p) => p.score > 0)
    .sort((a, b) => b.score - a.score)

  const open = pick(OPEN[tone], turn)
  if (/пример/i.test(question)) {
    const ex = pool.find((p) => /например|пример/i.test(p.text)) ?? ranked[0]
    const card = content.cards[turn % content.cards.length]
    return ex
      ? `${open}${ex.text}`
      : `${open}пример из карточек: «${card.q}» — ${card.a}`
  }

  if (ranked.length === 0) {
    return tone === 'gossip'
      ? `Хм, в этой подтеме прямого ответа на это нет. Но главное тут вот что: ${firstSentence(step.gossip)} Спроси что-нибудь про «${step.title}» — разберём.`
      : `В материале этой подтемы нет прямого ответа на этот вопрос. Главное на слайде: ${firstSentence(step.tutor)} Задай вопрос про «${step.title}» — помогу разобраться.`
  }

  const best = ranked[0].text
  const second = ranked.find((r) => r.text !== best && r.score >= ranked[0].score * 0.6)?.text
  const tail = tone === 'gossip' ? ' Понятно? Если нет — жми «Объясни ещё проще».' : ''
  return `${open}${best}${second ? ` ${second}` : ''}${tail}`
}
