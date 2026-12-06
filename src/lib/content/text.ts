/**
 * Небольшой «NLP-лайт» для русского текста без нейросети: предложения, ключевые термины,
 * поиск похожих фраз. Используется генератором из конспекта, добором этапов урока
 * и контекстными ответами репетитора без Gemini.
 */

const STOP = new Set(
  (
    'который которая которое которые которых которым также этого этому этими этот этих этой может можно могут очень более менее ' +
    'после перед между через когда потому поэтому однако только всего чтобы этом является являются были было будет будут всех ' +
    'всего свой своих своей такой такие такая другой других другие время части часть около почти тогда здесь там тоже даже ' +
    'нужно надо если или либо ещё уже есть нет быть стать стал стала стали самый самая самые каждый каждая каждое многие много ' +
    'несколько какой какая какие весь вся всё все они она оно него неё них нему ними себя себе этот того тому теми чего чему ' +
    'именно например обычно сначала затем потом потому вместе против внутри снаружи около вокруг вдоль ради благодаря ' +
    'называют называется называются представляет собой состоит состоят происходит происходят использует используют ' +
    'из-за сколько примерно равен равна равно равны кажется помощью почему поскольку словно будто никогда всегда иногда часто ' +
    'первый первая первое второй вторая третий новый новая новые большой большая малый главный главная основной основная'
  ).split(' '),
)

// Числа с разделителями разрядов («300 000», «1,33») — одним токеном, чтобы не дробить их на «300» и «000».
const WORD_RE = /[A-Za-zА-Яа-яЁё][A-Za-zА-Яа-яЁё-]*|\d+(?:[ \u00A0]\d{3})*(?:[.,]\d+)?/g

/** Глаголы, деепричастия и наречия на -о — плохие термины и плохие неверные варианты. */
const VERBISH = /(?:ться|тся|ть|ает|яет|ают|яют|ует|уют|ёт|ит|ят|ешь|ишь|ал|ала|али|ало|ил|ила|или|ило|ел|ела|ели|ался|алась|ались|вшись|вши|ющий|ющая|ющее|ющие)$/i

/** Грубый класс слова — чтобы неверные варианты теста были той же «формы», что и правильный. */
export function wordClass(w: string): 'number' | 'adj' | 'noun' {
  if (/^\d/.test(w)) return 'number'
  if (/(?:ый|ий|ой|ая|яя|ое|ее|ые|ие|ых|их|ым|им|ую|юю|ого|его|ому|ему|ыми|ими)$/i.test(w)) return 'adj'
  return 'noun'
}

/** Годы и «настоящие» числа — хорошие термины; «000» и дроби — нет. */
const goodNumber = (w: string) => /^[1-9]\d{2,3}$/.test(w)

/** Разбить текст на предложения (сохраняя исходный регистр). */
export function splitSentences(text: string): string[] {
  return text
    .replace(/\r/g, '')
    .split(/\n+/)
    .flatMap((line) => line.split(/(?<=[.!?…])\s+(?=[А-ЯЁA-Z0-9«"(])/))
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
}

/** Строка похожа на заголовок: короткая, без точки в конце. */
export const isHeading = (line: string) =>
  line.length >= 3 && line.length <= 60 && !/[.!?…:;,]$/.test(line) && line.split(' ').length <= 7

/** Основа слова для сравнения: первые 5 букв в нижнем регистре (грубая, но устойчивая «стемминг»-замена). */
export const stem = (w: string) => w.toLowerCase().replace(/ё/g, 'е').slice(0, 5)

export function words(text: string): string[] {
  return text.match(WORD_RE) ?? []
}

export function contentStems(text: string): Set<string> {
  return new Set(
    words(text)
      .filter((w) => w.length >= 4 && !STOP.has(w.toLowerCase()))
      .map(stem),
  )
}

/**
 * Ключевые термины с весами: частота + бонусы за «имя собственное» в середине предложения,
 * число/год и длину слова. Возвращает слова в исходной форме (как в тексте).
 */
export function extractTerms(sentences: string[], limit = 30): string[] {
  const score = new Map<string, { word: string; score: number }>()
  for (const sentence of sentences) {
    const list = words(sentence)
    list.forEach((w, i) => {
      const lower = w.toLowerCase()
      const isNumber = /^\d/.test(w)
      if (isNumber && !goodNumber(w)) return
      if (!isNumber && (w.length < 5 || STOP.has(lower) || VERBISH.test(lower))) return
      const key = stem(w)
      const prev = score.get(key)
      const bonus = (isNumber ? 2.5 : 0) + (i > 0 && /^[А-ЯЁA-Z]/.test(w) ? 2 : 0) + Math.min(w.length, 12) / 12
      if (prev) prev.score += 1 + bonus * 0.3
      else score.set(key, { word: w, score: 1 + bonus })
    })
  }
  return [...score.values()].sort((a, b) => b.score - a.score).slice(0, limit).map((x) => x.word)
}

/** Самый «весомый» термин, который встречается в предложении. */
export function termIn(sentence: string, terms: string[]): string | null {
  const list = words(sentence)
  for (const t of terms) {
    const hit = list.find((w) => w === t)
    if (hit) return hit
  }
  return null
}

/** Заменить первое вхождение слова на заглушку. */
export function blank(sentence: string, word: string, filler = '…'): string {
  const i = sentence.indexOf(word)
  return i === -1 ? sentence : `${sentence.slice(0, i)}${filler}${sentence.slice(i + word.length)}`
}

/** Первое предложение текста. */
export const firstSentence = (text: string) => splitSentences(text)[0] ?? text

/** Обрезать по словам. */
export function clip(text: string, max: number): string {
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 12)).replace(/[,;:—–-]\s*$/, '')}…`
}

/** Детерминированное перемешивание (одинаковое при каждом открытии — удобно для повторения). */
export function seededShuffle<T>(list: T[], seed: string): T[] {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0
    const j = h % (i + 1)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** Насколько предложение отвечает на вопрос: число общих основ слов. */
export function overlap(a: Set<string>, sentence: string): number {
  let n = 0
  contentStems(sentence).forEach((s) => a.has(s) && n++)
  return n
}
