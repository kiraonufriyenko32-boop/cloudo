import type { CheckType, PrepHours } from './courses'
import { sanitizeContent } from './content/validate'
import type { BoardStep, SubtopicContent, Tone } from './content/types'
import { daysFromToday, fromKey, type DateKey } from './dates'

/**
 * Промпты Claude. Один набор для обоих путей: Claude API по ключу и Claude внутри claude.ai.
 * Весь учебный контент — строго на украинском; модель обязана раскрывать тему по сути,
 * а не пересказывать формулировку задания.
 */

export const NOTES_PROMPT_MAX = 30_000

export interface CourseRequest {
  title: string
  targetGrade: number
  checkType: CheckType
  examDate: DateKey
  prepHours: PrepHours | null
  /** Сколько подтем нужно */
  count: number
  /** Материалы ученика (конспект, тексты файлов, пересказ фото) */
  notes?: string
}

export interface OutlineItem {
  title: string
  focus: string
}

/** Ответ модели не подошёл (сломанный JSON, пусто, без схем). */
export class BadResponseError extends Error {
  constructor(message = 'bad-response') {
    super(message)
  }
}

export const UKRAINIAN_RULE =
  'ЖОРСТКЕ ПРАВИЛО МОВИ: увесь навчальний контент — назви підтем і кроків, пояснення, визначення, терміни, ' +
  'підписи на схемах, нотатки, флеш-картки, запитання й варіанти тесту, завдання з пропусками та відповіді — ' +
  'пиши ВИКЛЮЧНО грамотною українською мовою (українська шкільна термінологія), без помилок, без пробілів перед комами й крапками. ' +
  'Жодного слова російською, навіть якщо тема чи матеріали учня написані російською — перекладай українською. Власні назви та формули залишай як є.'

const DEPTH_RULE =
  'ЗАБОРОНЕНО відповідати загальними фразами із завдання чи плану уроку («опрацювати презентацію», «вивчити визначення», ' +
  '«підготуватися до роботи», «розглянемо тему», «це важлива тема»). Кожне речення має містити конкретний навчальний зміст: ' +
  'справжнє шкільне визначення, закон, правило, формулу, порівняння, спосіб чи алгоритм дій або практичний приклад з числами й назвами.'

const CHECK_UK: Record<CheckType, string> = {
  test: 'тест',
  independent: 'самостійна робота',
  control: 'контрольна робота',
  exam: 'іспит / ДПА',
}

/** Общий контекст курса: тема, цель, проверка, правила языка и глубины, материалы ученика. */
function courseContext(req: CourseRequest): string[] {
  const days = Math.max(1, daysFromToday(req.examDate))
  const hours = req.prepHours ? (req.prepHours === 4 ? '4 і більше годин' : `${req.prepHours} год`) : null
  const depth =
    req.targetGrade >= 10
      ? 'Учень цілиться на високий бал: пояснюй глибоко, з тонкощами і типовими пастками.'
      : req.targetGrade >= 7
        ? 'Учень хоче впевнений середній-високий бал: чітко, по суті, ключові факти і приклади.'
        : 'Учневі важливо зрозуміти базу: тільки найголовніше, простими словами, без перевантаження.'
  const date = new Intl.DateTimeFormat('uk-UA', { weekday: 'long', day: 'numeric', month: 'long' }).format(fromKey(req.examDate))
  return [
    'Ти — досвідчений шкільний учитель і методист освітнього застосунку Cloudo. Складаєш навчальний маршрут для українського школяра.',
    UKRAINIAN_RULE,
    DEPTH_RULE,
    '',
    `Тема: «${req.title}».`,
    `Перевірка: ${CHECK_UK[req.checkType]}, ${date} (через ${days} дн.).${hours ? ` Часу на підготовку: ${hours}.` : ''}`,
    `Мета: ${req.targetGrade} з 12. ${depth}`,
    ...(req.notes
      ? [
          '',
          'Учень надіслав свої матеріали (конспект, параграф, текст презентації, переказ фото). Глибоко й детально розбери їх ПО СУТІ:',
          'виділи кожне визначення, закон, правило, формулу, класифікацію, спосіб дій і приклад та поясни їх.',
          'Якщо матеріали — лише короткий опис чи завдання вчителя (наприклад, «опрацювати презентацію про способи розділення сумішей»), ' +
            'НЕ переказуй цей опис, а сам повністю розкрий шкільний матеріал з цієї теми за програмою.',
          'Якщо в матеріалах є помилка — не повторюй її мовчки, а м’яко виправ у поясненні.',
          '--- МАТЕРІАЛИ ---',
          req.notes.slice(0, NOTES_PROMPT_MAX),
          '--- КІНЕЦЬ МАТЕРІАЛІВ ---',
        ]
      : ['', 'Матеріалів учень не надіслав — сам повністю розкрий шкільний матеріал з цієї теми за програмою.']),
  ]
}

export function outlinePrompt(req: CourseRequest): string {
  return [
    ...courseContext(req),
    '',
    `Склади план: рівно ${req.count} підтем у логічному порядку, від простого до складного, що разом повністю покривають тему.`,
    `Остання підтема — підсумкове повторення у форматі «${CHECK_UK[req.checkType]}».`,
    'Для кожної: title — конкретна назва (2–5 слів, наприклад «Фільтрування суміші», а не «Частина 1»), focus — одне речення: які саме визначення, правила чи способи вивчаємо.',
    '',
    'Відповідь — тільки JSON без пояснень і без markdown: {"subtopics":[{"title":"…","focus":"…"}]}',
  ].join('\n')
}

const BOARD_FORMAT = `Відповідь — тільки один JSON-об'єкт без пояснень і без markdown:
{"steps":[{"title":"…","explanation":"…","gossip":"…","tip":"…","keyFacts":["…","…"],"svg":"<svg viewBox=\\"0 0 600 260\\" xmlns=\\"http://www.w3.org/2000/svg\\">…</svg>"}]}`

const DRILL_FORMAT = `Відповідь — тільки один JSON-об'єкт без пояснень і без markdown:
{"cards":[{"q":"…","a":"…"}],
 "quiz":[{"q":"…","options":["…","…","…","…"],"correct":0,"why":"…","trap":"…"}],
 "practice":[{"text":"… [[слово]] …","distractors":["…","…"]}]}`

/** Спільна шапка обох запитів підтеми: контекст курсу, план і що саме складаємо. */
function subtopicHead(req: CourseRequest, plan: OutlineItem[], index: number): string[] {
  const item = plan[index]
  return [
    ...courseContext(req),
    '',
    'План маршруту:',
    ...plan.map((p, i) => `${i + 1}. ${p.title} — ${p.focus}`),
    '',
    `Зараз працюємо ТІЛЬКИ з підтемою №${index + 1} «${item.title}» (${item.focus}). Не повторюй зміст інших підтем.`,
    index === plan.length - 1 ? `Це підсумкове повторення всієї теми у форматі «${CHECK_UK[req.checkType]}».` : '',
    'Ключові поняття підтеми — 5–7 визначень, правил, формул чи способів, які будуть на перевірці. Увесь урок про них.',
    '',
  ]
}

const tidyLines = (lines: string[]) => lines.filter((line, i, all) => line !== '' || all[i - 1] !== '').join('\n')

/** Запит 1 із 2: слайди інтерактивної дошки з поясненнями й SVG-схемами. */
export function boardPrompt(req: CourseRequest, plan: OutlineItem[], index: number): string {
  return tidyLines([
    ...subtopicHead(req, plan, index),
    'Склади steps — 3 слайди інтерактивної дошки (4, якщо тема складна). Кожен слайд:',
    '  • title — конкретний заголовок слайда (до 6 слів), що називає поняття чи спосіб (не «Головна думка», не «Частина 1»);',
    '  • explanation — детальне пояснення: 3–4 ЦІЛИХ закінчених речення зі справжнім змістом (визначення, як працює, приклад). Ніколи не обривай речення;',
    '  • gossip — той самий зміст «на мемах і плітках»: жваво, з гумором, як подруга переказує, 2–3 цілих речення, без грубощів і емодзі;',
    '  • tip — рукописний лайфхак для запам’ятовування: асоціація, мнемоніка чи міні-шпаргалка до контрольної (1 речення). НЕ повторюй explanation;',
    '  • keyFacts — 2–3 закінчені факти чи формули для шпаргалки (кожен — коротке речення до 90 символів);',
    '  • svg — наочна схема саме до цього слайда: повний SVG з viewBox="0 0 600 260".',
    '',
    'Правила для svg:',
    '  – Вид схеми обирай за змістом: процес зі стрілками, порівняльні блоки чи таблиця, будова (колба, фільтр, прилад, клітина), формула з розшифровкою, графік, покроковий алгоритм.',
    '  – 8–25 елементів: rect (rx 12–16), circle, ellipse, line, path, polygon, text; стрілки — через <defs><marker id="a" …><path …/></marker></defs> і marker-end="url(#a)". Схема компактна: до 2500 символів.',
    '  – Палітра: небесно-блакитний #38BDF8 (заливка #E0F2FE, темний #0284C7), смарагдовий #10B981 (заливка #D1FAE5), бурштиновий #F59E0B (заливка #FEF3C7), текст #1E293B, товщина ліній 3.',
    '  – Підписи українською, у називному відмінку, змістовні (речовини, стадії, числа, формули): font-size 15–20, text-anchor="middle", усе в межах 600×260, підписи не накладаються.',
    "  – Атрибути пиши в одинарних лапках (x='10'), щоб не ламати JSON; символ & пиши як &amp;.",
    '  – ЗАБОРОНЕНО: один порожній прямокутник, дубль заголовка слайда як єдиний напис, <script>, <style>, <image>, <foreignObject>, href, атрибути style й on*.',
    '',
    'Усі факти, формули й визначення мають бути точними. Не вигадуй.',
    BOARD_FORMAT,
  ])
}

/** Запит 2 із 2: флеш-картки, міні-тест і «Збери думку». */
export function drillPrompt(req: CourseRequest, plan: OutlineItem[], index: number): string {
  return tidyLines([
    ...subtopicHead(req, plan, index),
    'Склади завдання для закріплення цієї підтеми.',
    'cards — 5–6 флеш-карток у форматі «термін або чітке запитання → повне шкільне визначення або алгоритм»:',
    '  q — термін («Фільтрування») чи чітке запитання («Як відокремити пісок від води?»); a — повне грамотне визначення чи алгоритм (1–3 речення).',
    '  ЗАБОРОНЕНО картки «Встав пропущене», «Розкажи про…», «Що ти знаєш про…». Кожна картка — про окреме ключове поняття, без повторів.',
    'quiz — 3–4 запитання на розуміння головного: q, options — рівно 4 різні варіанти, correct — індекс правильного (0–3, на різних позиціях), why — чому правильно (1–2 речення), trap — у чому пастка найпідступнішого неправильного варіанта.',
    'practice — 2–3 завдання «Збери думку»: text — одне-два речення-правила, де 1–2 ключові слова взяті в [[подвійні квадратні дужки]], наприклад «Суміш піску й води розділяють [[фільтруванням]]»; distractors — 2 правдоподібні зайві слова тієї ж форми.',
    '',
    'Усі факти, формули й визначення мають бути точними. Не вигадуй.',
    DRILL_FORMAT,
  ])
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
          svg: s.svg,
          shapes: s.shapes,
        }
      })
    : []
  const content = sanitizeContent({ ...raw, steps }, idPrefix)
  if (!content) throw new BadResponseError()
  return content
}

// ---------- Репетитор ----------

export interface TutorTurn {
  role: 'user' | 'tutor'
  text: string
}

export interface TutorRequest {
  courseTitle: string
  subtopicTitle: string
  step: BoardStep
  tone: Tone
  question: string
  history: TutorTurn[]
  /** «Поясни ще простіше» */
  simpler?: boolean
}

const TONE_RULES: Record<Tone, string> = {
  tutor: 'Ти — доброзичливий репетитор: зрозуміло, структуровано, по суті, теплим тоном.',
  gossip:
    'Ти — подруга, яка переказує тему «на мемах і плітках»: жваво, з гумором і простими порівняннями, але без грубощів, емодзі й без спотворення фактів.',
}

export function tutorRules(req: TutorRequest): string {
  const context = [
    `Курс: «${req.courseTitle}». Підтема: «${req.subtopicTitle}». Слайд: «${req.step.title}».`,
    `Пояснення на слайді: ${req.step.tutor}`,
    `Ключові факти: ${req.step.tutorNotes.join(' ')}`,
  ].join('\n')
  return `${TONE_RULES[req.tone]} ${UKRAINIAN_RULE} Відповідай ВИКЛЮЧНО українською, навіть якщо учень пише російською: 2–5 цілих речень з конкретним змістом, без markdown-розмітки. Спирайся на контекст слайда; якщо запитання не по темі — м’яко поверни до неї.\n\n${context}`
}

export const tutorQuestion = (req: TutorRequest) =>
  req.simpler ? 'Поясни цей слайд ще простіше: як для п’ятикласника, з одним побутовим порівнянням.' : req.question

/** Убрать markdown из ответа репетитора. */
export const cleanTutorText = (text: string) =>
  text
    .replace(/[*_#`]+/g, '')
    .trim()
    .slice(0, 1500)

/** Пересказ фото и сканов учебных материалов. */
export const DIGEST_PROMPT = (title: string) =>
  [
    `Це навчальні матеріали учня з теми «${title}» (сторінки підручника, конспект, слайди презентації, фото дошки).`,
    'Перепиши й структуруй УСЕ навчальне, що в них є: заголовки розділів на окремих рядках, під ними цілі речення; визначення у вигляді «Термін — це …».',
    'Зберігай точні дати, числа, формули й імена. Пиши грамотною українською. Нічого не вигадуй і не додавай від себе.',
  ].join('\n')
