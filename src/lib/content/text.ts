/**
 * Небольшой «NLP-лайт» для украинского (и русского) текста без нейросети: предложения, ключевые термины,
 * поиск похожих фраз. Используется генератором из конспекта, добором этапов урока
 * и контекстными ответами репетитора без Gemini.
 */

const STOP = new Set(
  // українські службові слова
  (
    'який яка яке які якого якої якому якій яким якими яких також цього цьому цими цей цих цієї цією може можна можуть дуже ' +
    'більш менш більше менше після перед між через коли тому однак тільки лише всього щоб були буде будуть всіх свій своїх ' +
    'своєї такий такі така інший інших інші частина частини близько майже тоді навіть треба потрібно якщо або немає бути ' +
    'стати стала стали самий кожен кожна кожне багато кілька вони вона воно його неї ними себе собі саме наприклад зазвичай ' +
    'спочатку потім разом проти всередині навколо вздовж завдяки називають називається називаються являє собою складається ' +
    'складаються відбувається відбуваються використовує використовують скільки приблизно дорівнює здається допомогою чому ' +
    'оскільки ніколи завжди іноді часто перший перша перше другий друга третій новий нова нові великий велика малий головний ' +
    'головна основний основна тобто звідси протягом внаслідок відповідно зокрема більшість деякі деяких завжди отже ' +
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

/** Буквы украинского и русского алфавитов + латиница */
const LETTER = 'A-Za-zА-Яа-яЁёҐґЄєІіЇї'
// Числа с разделителями разрядов («300 000», «1,33») — одним токеном, чтобы не дробить их на «300» и «000».
// Апостроф внутри слова («м’яз», «п'ять») — часть слова.
const WORD_RE = new RegExp(`[${LETTER}](?:[${LETTER}-]|['’ʼ](?=[${LETTER}]))*|\\d+(?:[ \\u00A0]\\d{3})*(?:[.,]\\d+)?`, 'g')
const CAPITAL = /^[A-ZА-ЯЁҐЄІЇ]/

/** Дієслова й дієприслівники — погані терміни й погані неправильні варіанти (укр. + рус. закінчення). */
const VERBISH_UK =
  /(?:ується|юється|ються|ється|ться|тися|ати|яти|ити|іти|ути|ає|яє|ує|ює|ють|ають|яють|ують|юють|ить|ять|ував|увала|ували|ила|или|ило|ючи|учи|ачи|ячи|вши)$/i
const VERBISH =
  /(?:ться|тся|ть|ает|яет|ают|яют|ует|уют|ёт|ит|ят|ешь|ишь|ал|ала|али|ало|ил|ила|или|ило|ел|ела|ели|ался|алась|ались|вшись|вши|ющий|ющая|ющее|ющие)$/i

/** Грубый класс слова — чтобы неверные варианты теста были той же «формы», что и правильный. */
export function wordClass(w: string): 'number' | 'adj' | 'noun' {
  if (/^\d/.test(w)) return 'number'
  if (
    /(?:ый|ий|ій|ой|ая|яя|ое|ее|ые|ие|ых|их|ым|им|ім|ую|юю|ого|его|ому|ему|ыми|ими|ої|ою|ова|ева|ська|цька|ове|ське|цьке|ові|ські|цькі)$/i.test(
      w,
    )
  )
    return 'adj'
  return 'noun'
}

/** Годы и «настоящие» числа — хорошие термины; «000» и дроби — нет. */
const goodNumber = (w: string) => /^[1-9]\d{2,3}$/.test(w)

/** Разбить текст на предложения (сохраняя исходный регистр). */
export function splitSentences(text: string): string[] {
  return text
    .replace(/\r/g, '')
    .split(/\n+/)
    .flatMap((line) => line.split(/(?<=[.!?…])\s+(?=[А-ЯЁҐЄІЇA-Z0-9«"(])/))
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
}

/** Строка похожа на заголовок: короткая, без точки в конце. */
export const isHeading = (line: string) =>
  line.length >= 3 && line.length <= 60 && !/[.!?…:;,]$/.test(line) && line.split(' ').length <= 7

/** Основа слова для сравнения: первые 5 букв в нижнем регистре (грубая, но устойчивая «стемминг»-замена). */
export const stem = (w: string) => w.toLowerCase().replace(/ё/g, 'е').replace(/['’ʼ]/g, '').slice(0, 5)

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
      if (!isNumber && (w.length < 5 || STOP.has(lower) || VERBISH.test(lower) || VERBISH_UK.test(lower))) return
      const key = stem(w)
      const prev = score.get(key)
      const bonus = (isNumber ? 2.5 : 0) + (i > 0 && CAPITAL.test(w) ? 2 : 0) + Math.min(w.length, 12) / 12
      if (prev) prev.score += 1 + bonus * 0.3
      else score.set(key, { word: w, score: 1 + bonus })
    })
  }
  return [...score.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.word)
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

/**
 * Уложить текст в max символов только целыми предложениями (без обрыва на середине).
 * Если даже первое предложение длиннее max — оно остаётся целым: обрезать мысль хуже, чем чуть превысить длину.
 */
export function wholeSentences(text: string, max: number): string {
  const list = splitSentences(text)
  let out = ''
  for (const s of list) {
    const next = out ? `${out} ${s}` : s
    if (out && next.length > max) break
    out = next
  }
  return out
}

/** Обрезать по словам (только для служебных подписей, не для учебного текста). */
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

/** Розбити підпис на рядки цілими словами (без обрізання слів). */
export function wrapWords(text: string, width: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const w of text.split(/\s+/).filter(Boolean)) {
    if (line && `${line} ${w}`.length > width) {
      lines.push(line)
      line = w
    } else line = line ? `${line} ${w}` : w
  }
  if (line) lines.push(line)
  return lines
}

/**
 * Привести текст в порядок: убрать пробелы перед знаками препинания и вокруг апострофа
 * (так текст приходит из PDF и PowerPoint: «елементів , сполучених», «зв ’ язками»).
 */
export function tidy(text: string): string {
  return text
    .replace(/[ \t\u00A0]+([,.;:!?…»)\]])/g, '$1')
    .replace(/([«(\[])[ \t\u00A0]+/g, '$1')
    .replace(new RegExp(`([${LETTER}])[ \\t\\u00A0]*(['’ʼ])[ \\t\\u00A0]*([${LETTER}])`, 'g'), '$1’$3')
    .replace(/[ \t\u00A0]{2,}/g, ' ')
}

const SUBJECT_STOP = new Set(
  'під при у в на із з зі до для після перед коли якщо це цей ця ці він вона воно вони тому тоді також крім завдяки через між серед навколо щоб але і й та а або як що де там тут кожен кожна усі всі все такі так отже потім спочатку далі ще уже вже по за над від без про о об під при в во на с со из к ко для после перед когда если это этот эта эти он она оно они поэтому тогда также кроме благодаря через между среди чтобы но и а или как что где там тут каждый все всё такие так итак потом сначала далее еще уже по за над от без про'.split(
    ' ',
  ),
)
const LINK_VERBS = /^(?:є|був|була|було|були|буде|будуть|есть|был|была|было|были|будет|будут)$/i

/**
 * Підмет речення: слова до першого дієслова («Темнова фаза відбувається…» → «Темнова фаза»).
 * Повертає 1–3 слова в називному відмінку або null, якщо речення починається з прийменника,
 * займенника чи сполучника — тоді чесно визначити підмет без нейромережі не вийде.
 */
export function sentenceSubject(sentence: string): string | null {
  const head = sentence.split(/[,:;—–(]/)[0]
  const list = words(head)
  if (list.length < 2) return null
  if (SUBJECT_STOP.has(list[0].toLowerCase()) || /^\d/.test(list[0])) return null
  const verbAt = list.findIndex((w, i) => i > 0 && (VERBISH_UK.test(w) || VERBISH.test(w) || LINK_VERBS.test(w)))
  const end = verbAt === -1 ? (head.length < sentence.length ? list.length : -1) : verbAt
  if (end < 1 || end > 3) return null
  const subject = list.slice(0, end)
  if (subject.some((w) => SUBJECT_STOP.has(w.toLowerCase()) || w.length < 3)) return null
  return subject.join(' ')
}
