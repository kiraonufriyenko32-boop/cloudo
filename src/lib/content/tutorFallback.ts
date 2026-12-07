import { L } from '../i18n'
import { contentStems, firstSentence, overlap, splitSentences } from './text'
import type { FullContent, Tone } from './types'

/**
 * Ответы «репетитора» без Gemini: ищем в материале урока (доска, карточки, тест)
 * предложения, которые лучше всего отвечают на вопрос, и подаём их в выбранном тоне.
 * Ничего не выдумываем — только то, что уже есть в подтеме.
 */

const OPEN: Record<Tone, string[]> = {
  tutor: ['Гарне запитання. ', 'Дивись: ', 'Давай розберемо. '],
  gossip: ['Окей, слухай: ', 'Коротше, ', 'Так, увага: '],
}

const pick = <T,>(list: T[], n: number) => list[n % list.length]
const endDot = (s: string) => (/[.!?…]$/.test(s) ? s : `${s}.`)

/** «Объясни ещё проще»: с каждым нажатием — следующая, более короткая и бытовая подача. */
export function simplerAnswer(content: FullContent, stepIndex: number, tone: Tone, level: number): string {
  const step = content.steps[stepIndex]
  const own = splitSentences(tone === 'gossip' ? step.gossip : step.tutor)
  const notes = tone === 'gossip' ? step.gossipNotes : step.tutorNotes
  const sentence = own[level % Math.max(1, own.length)] ?? firstSentence(step.tutor)
  const card = content.cards[level % content.cards.length]

  if (tone === 'gossip') {
    if (level === 0) return `Окей, ще простіше: ${sentence}${notes[0] ? ` Коротше: ${endDot(notes[0])}` : ''}`
    if (level === 1) return `Зовсім на пальцях: ${firstSentence(step.tutor)} Якщо коротко — це і є «${step.title}».`
    return `Давай так: уяви, що подруга питає тебе «${card.q}». Ти відповідаєш: «${card.a}» От і все, що треба запам’ятати.`
  }
  if (level === 0) return `Зовсім просто: ${sentence}${notes.length ? ` Запам’ятай: ${notes.map(endDot).join(' ')}` : ''}`
  if (level === 1) return `Однією фразою: ${firstSentence(step.tutor)}`
  return `Перевіримо на прикладі. Запитання: «${card.q}» Відповідь: ${card.a}`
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
  if (/приклад|пример/i.test(question)) {
    const ex = pool.find((p) => /наприклад|приклад|например|пример/i.test(p.text)) ?? ranked[0]
    const card = content.cards[turn % content.cards.length]
    return ex
      ? `${open}${ex.text}`
      : `${open}приклад із карток: «${card.q}» — ${card.a}`
  }

  if (ranked.length === 0) {
    return tone === 'gossip'
      ? `Хм, у цій підтемі прямої відповіді на це немає. Але головне тут ось що: ${firstSentence(step.gossip)} Запитай щось про «${step.title}» — розберемо.`
      : `У матеріалі цієї підтеми немає прямої відповіді на це запитання. Головне на слайді: ${firstSentence(step.tutor)} Постав запитання про «${step.title}» — допоможу розібратися.`
  }

  const best = ranked[0].text
  const second = ranked.find((r) => r.text !== best && r.score >= ranked[0].score * 0.6)?.text
  const tail = tone === 'gossip' ? ` Зрозуміло? Якщо ні — тисни «${L('Объясни ещё проще', 'Поясни ще простіше')}».` : ''
  return `${open}${best}${second ? ` ${second}` : ''}${tail}`
}
