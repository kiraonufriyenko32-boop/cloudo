import { L } from './i18n'
import { sanitizeContent } from './content/validate'
import type { BoardStep, SubtopicContent, Tone } from './content/types'
import { type CheckType, type PrepHours } from './courses'
import { daysFromToday, fromKey, type DateKey } from './dates'
import type { MaterialItem, MaterialKind } from './materials/types'

/**
 * Генерация курса через Gemini REST API (актуальная Flash-модель) со строгой JSON-схемой ответа.
 * Весь учебный контент Gemini пишет строго на украинском — это жёсткое правило в каждом промпте.
 * Любая ошибка превращается в понятный GeminiError — вызывающий код уходит в демо-режим.
 */

/**
 * Модели по порядку предпочтения. gemini-2.5-flash отключена Google (октябрь 2026),
 * поэтому основная — актуальная Flash. Если модель выведена из оборота (404), перегружена (5xx)
 * или упёрлась в свой лимит (429), запрос автоматически уходит на следующую.
 */
export const GEMINI_MODELS = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash'] as const
export const GEMINI_MODEL = GEMINI_MODELS[0]
/** Последняя модель, которая ответила успешно — с неё и начинаем следующий запрос. */
let workingModel: string = GEMINI_MODEL
const API = 'https://generativelanguage.googleapis.com/v1beta/models'
// Модели Gemini 3.x «думают» перед ответом, поэтому таймауты с запасом:
// большой курс в JSON может собираться несколько минут.
const OUTLINE_TIMEOUT_MS = 60_000
const SUBTOPIC_TIMEOUT_MS = 120_000
const CHECK_TIMEOUT_MS = 45_000
const TUTOR_TIMEOUT_MS = 60_000
const DIGEST_TIMEOUT_MS = 300_000
/** Короткое «размышление» для быстрых запросов (проверка ключа, чат). Поддерживают 3.8 и 3.5 Flash. */
const FAST_THINKING = { thinkingLevel: 'low' }
/** Сколько текста материалов уходит в промпт курса */
export const NOTES_PROMPT_MAX = 30_000

export type GeminiErrorKind = 'no-key' | 'auth' | 'quota' | 'network' | 'timeout' | 'bad-response' | 'server' | 'model'

export class GeminiError extends Error {
  kind: GeminiErrorKind
  /** Код и текст ошибки ровно так, как их вернул Google API */
  googleStatus?: string
  googleMessage?: string
  constructor(kind: GeminiErrorKind, message?: string) {
    super(message ?? kind)
    this.kind = kind
  }
}

/** Человеческое объяснение ошибки — для уведомления о демо-режиме и проверки ключа. */
export function describeGeminiError(e: unknown): string {
  const kind = e instanceof GeminiError ? e.kind : 'network'
  switch (kind) {
    case 'no-key':
      return L('Ключ Gemini API не добавлен', 'Ключ Gemini API не додано')
    case 'auth':
      return L('Gemini не принял ключ — проверь его в Настройках', 'Gemini не прийняв ключ — перевір його в Налаштуваннях')
    case 'quota':
      return L('Лимит запросов Gemini исчерпан, попробуй позже', 'Ліміт запитів Gemini вичерпано, спробуй пізніше')
    case 'timeout':
      return L('Gemini слишком долго не отвечал', 'Gemini занадто довго не відповідав')
    case 'bad-response':
      return L('Gemini вернул неполный ответ', 'Gemini повернув неповну відповідь')
    case 'server':
      return L('Серверы Gemini сейчас перегружены — попробуй через пару минут', 'Сервери Gemini зараз перевантажені — спробуй за кілька хвилин')
    case 'model':
      return L('Модель Gemini сейчас недоступна', 'Модель Gemini зараз недоступна')
    default:
      return L('Нет связи с Gemini', 'Немає зв’язку з Gemini')
  }
}

export interface CourseRequest {
  title: string
  targetGrade: number
  checkType: CheckType
  examDate: DateKey
  prepHours: PrepHours | null
  /** Сколько подтем нужно (рассчитано по оставшемуся времени) */
  count: number
  /** Конспект пользователя: если есть, курс строится строго по нему */
  notes?: string
}

export interface GeneratedSubtopic {
  title: string
  content: SubtopicContent
}

// ---------- JSON-схема ответа (подмножество OpenAPI, которое понимает Gemini) ----------

const STR = { type: 'STRING' }
const NUM = { type: 'NUMBER' }

const SHAPE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    kind: { type: 'STRING', enum: ['circle', 'ellipse', 'rect', 'line', 'arrow', 'curve', 'arc', 'text', 'dot'] },
    x: NUM,
    y: NUM,
    x2: NUM,
    y2: NUM,
    w: NUM,
    h: NUM,
    r: NUM,
    text: STR,
    color: { type: 'STRING', enum: ['sky', 'deep', 'ink', 'muted', 'coral', 'mint', 'amber'] },
    fill: { type: 'BOOLEAN' },
  },
  required: ['kind', 'x', 'y'],
}

/** Содержимое одной подтемы (без названия — оно приходит из плана курса). */
const SUBTOPIC_SCHEMA = {
  type: 'OBJECT',
  properties: {
    steps: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          title: STR,
          tutor: STR,
          gossip: STR,
          tutorNotes: { type: 'ARRAY', items: STR },
          gossipNotes: { type: 'ARRAY', items: STR },
          shapes: { type: 'ARRAY', items: SHAPE_SCHEMA },
        },
        required: ['title', 'tutor', 'gossip', 'tutorNotes', 'gossipNotes', 'shapes'],
      },
    },
    cards: {
      type: 'ARRAY',
      items: { type: 'OBJECT', properties: { q: STR, a: STR }, required: ['q', 'a'] },
    },
    quiz: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          q: STR,
          options: { type: 'ARRAY', items: STR },
          correct: { type: 'INTEGER' },
          why: STR,
          trap: STR,
        },
        required: ['q', 'options', 'correct', 'why', 'trap'],
      },
    },
    practice: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: { text: STR, distractors: { type: 'ARRAY', items: STR } },
        required: ['text', 'distractors'],
      },
    },
  },
  required: ['steps', 'cards', 'quiz', 'practice'],
}

/** План курса: только названия подтем и их фокус — маленький и быстрый ответ. */
const OUTLINE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    subtopics: {
      type: 'ARRAY',
      items: { type: 'OBJECT', properties: { title: STR, focus: STR }, required: ['title', 'focus'] },
    },
  },
  required: ['subtopics'],
}

/** Жёсткое правило языка — одинаковое для курса, конспекта материалов и репетитора. */
export const UKRAINIAN_RULE =
  'ЖОРСТКЕ ПРАВИЛО МОВИ: увесь навчальний контент — назви підтем і кроків, пояснення, визначення, терміни, ' +
  'підписи на схемах, нотатки на полях, флеш-картки, запитання й варіанти тесту, завдання з пропусками та відповіді — ' +
  'пиши ВИКЛЮЧНО українською мовою (українська шкільна термінологія). Жодного слова російською, навіть якщо тема ' +
  'чи матеріали учня написані російською — перекладай українською. Власні назви та формули залишай як є.'

/** Общий контекст курса: тема, цель, проверка, правило языка, материалы ученика. */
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
    'Ти — методист освітнього застосунку Cloudo. Складаєш навчальний маршрут для українського школяра.',
    UKRAINIAN_RULE,
    '',
    `Тема: «${req.title}».`,
    `Перевірка: ${CHECK_UK[req.checkType]}, ${date} (через ${days} дн.).${hours ? ` Часу на підготовку: ${hours}.` : ''}`,
    `Мета: ${req.targetGrade} з 12. ${depth}`,
    ...(req.notes
      ? [
          '',
          'ВАЖЛИВО: учень надіслав свої матеріали (конспект, параграф, презентації, переказ відео й посилань). Будуй усе СУВОРО за ними:',
          'не додавай фактів, яких у них немає. Якщо в матеріалах є помилка — не повторюй її мовчки, а м’яко виправ у поясненні.',
          'Якщо матеріали російською чи іншою мовою — усе одно пиши весь контент українською.',
          '--- МАТЕРІАЛИ ---',
          req.notes.slice(0, NOTES_PROMPT_MAX),
          '--- КІНЕЦЬ МАТЕРІАЛІВ ---',
        ]
      : []),
  ]
}

export function outlinePrompt(req: CourseRequest): string {
  return [
    ...courseContext(req),
    '',
    `Склади план: рівно ${req.count} підтем у логічному порядку, від простого до складного.`,
    `Остання підтема — підсумкове повторення у форматі «${CHECK_UK[req.checkType]}».`,
    req.notes ? 'Підтеми називай за розділами матеріалів учня.' : '',
    'Для кожної: title — коротка назва (2–5 слів), focus — одне речення: що саме вивчаємо в цій підтемі.',
    'Відповідь — тільки JSON за схемою.',
  ].join('\n')
}

export function subtopicPrompt(req: CourseRequest, plan: OutlineItem[], index: number): string {
  const item = plan[index]
  return [
    ...courseContext(req),
    '',
    'План маршруту:',
    ...plan.map((p, i) => `${i + 1}. ${p.title} — ${p.focus}`),
    '',
    `Зараз склади ТІЛЬКИ підтему №${index + 1} «${item.title}» (${item.focus}). Не повторюй зміст інших підтем.`,
    index === plan.length - 1 ? `Це підсумкове повторення всієї теми у форматі «${CHECK_UK[req.checkType]}».` : '',
    '- steps — 3 кроки пояснення для інтерактивної дошки (можна 4, якщо тема складна). У кожному кроці:',
    '  • title — заголовок кроку (до 6 слів);',
    '  • tutor — пояснення «доброзичливого репетитора»: 2–4 ЦІЛИХ закінчених речення, зрозуміло, структуровано, по суті. Ніколи не обривай речення;',
    '  • gossip — той самий зміст «на мемах і плітках»: жваво, з гумором, як подруга переказує простими словами, 2–4 цілих речення, без грубощів і емодзі;',
    'Спершу визнач для себе 5–7 КЛЮЧОВИХ понять, фактів, формул чи дат цієї підтеми — те, що найімовірніше буде на перевірці. Увесь урок крутиться навколо них.',
    '  • tutorNotes і gossipNotes — ключове: 2–3 ЗАКІНЧЕНІ факти або формули з того самого списку головного (кожен — окреме коротке речення до 90 символів).',
    '    Приклад для теми про воду: «0°C — температура плавлення і замерзання води», «100°C — температура кипіння води за нормального тиску».',
    '    НЕ пиши окремі вирвані слова на кшталт «ключове: температуру»;',
    '  • shapes — 5–12 простих SVG-примітивів, які разом малюють наочну схему до кроку.',
    '- cards — 5–6 флеш-карток, КОЖНА — про одне з ключових понять (визначення, формула, дата, причина → наслідок, відмінність між схожими поняттями).',
    '  q — конкретне запитання, на яке є одна точна відповідь (не «Що ти знаєш про…» і не «Розкажи про…»); a — 1–2 речення з точним фактом, як у шпаргалці.',
    '  Жодних дрібниць, другорядних деталей і повторів між картками. Картки разом мають покривати все головне підтеми.',
    '- quiz — 3–4 запитання міні-тесту на розуміння головного (не на дрібниці): q — запитання, options — рівно 4 різні варіанти, correct — індекс правильного (0–3, став правильний на різні позиції), why — чому відповідь правильна (1–2 речення), trap — у чому пастка найпідступнішого неправильного варіанта.',
    '- practice — 2–3 завдання «Збери думку»: text — одне-два речення-правила, де 1–2 ключові слова взяті в подвійні квадратні дужки, наприклад «Клітину відкрив [[Гук]] у [[1665]] році»; distractors — 2 правдоподібні зайві слова тієї ж форми.',
    '',
    'Правила для shapes. Полотно 400×260, початок координат — лівий верхній кут, тримайся в межах 16..384 по x і 20..244 по y.',
    '  circle: центр (x,y), радіус r. ellipse: центр (x,y), півосі w і h. rect: лівий верхній кут (x,y), розмір w×h, заокруглення r.',
    '  line і arrow: від (x,y) до (x2,y2). curve: дугова стрілка від (x,y) до (x2,y2), r — вигин від -60 до 60. arc — така сама дуга без наконечника.',
    '  dot: точка (x,y). color: sky, deep, ink, muted, coral, mint або amber. fill: true — м’яка заливка.',
    '  text: підпис до 24 символів, (x,y) — центр базової лінії; підписи не повинні налазити на фігури й один на одного.',
    'ПІДПИСИ НА СХЕМІ — це осмислені короткі поняття або стани з числами чи причинами, у НАЗИВНОМУ відмінку, українською.',
    '  Добре (стани води): «Лід (0°C)» → «Рідка вода» → «Кипіння і пара (100°C)». Добре (причина → наслідок): «Нагрівання» → «Плавлення льоду».',
    '  Погано: випадкові слова з тексту в непрямих відмінках («температуру», «замерзання», «плавлення» без змісту).',
    '  Блок схеми = rect або ellipse із заливкою + text усередині; стрілки (arrow/curve) показують перехід, причину або послідовність.',
    'Схема має справді пояснювати крок: будова, процес, порівняння, стрічка часу або ланцюжок причин.',
    '',
    'Усі факти, дати, формули й визначення мають бути точними. Не вигадуй. Відповідь — тільки JSON за схемою.',
  ]
    .filter((line, i, all) => line !== '' || all[i - 1] !== '')
    .join('\n')
}

const CHECK_UK: Record<CheckType, string> = {
  test: 'тест',
  independent: 'самостійна робота',
  control: 'контрольна робота',
  exam: 'іспит / ДПА',
}

async function request(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } catch (e) {
    if (controller.signal.aborted) throw new GeminiError('timeout')
    throw new GeminiError('network', e instanceof Error ? e.message : undefined)
  } finally {
    clearTimeout(timer)
  }
}

/** Разбор ошибки по коду и телу ответа: 400 из-за ключа ≠ 400 из-за самого запроса. */
async function errorFromResponse(res: Response): Promise<GeminiError> {
  let status = ''
  let text = ''
  try {
    const body = (await res.json()) as { error?: { message?: string; status?: string } }
    status = body.error?.status ?? ''
    text = body.error?.message ?? ''
  } catch {
    /* тело не JSON — решаем по коду */
  }
  const message = `${status} ${text}`
  const keyProblem = /api[ _-]?key|API_KEY|PERMISSION_DENIED|UNAUTHENTICATED|ACCESS_TOKEN/i.test(message)
  const kind: GeminiErrorKind =
    res.status === 401 || res.status === 403 || (res.status === 400 && keyProblem)
      ? 'auth'
      : res.status === 429
        ? 'quota'
        : res.status === 404
          ? 'model'
          : res.status >= 500
            ? 'server'
            : 'bad-response'
  const err = new GeminiError(kind, `HTTP ${res.status} ${message}`)
  err.googleStatus = status || `HTTP ${res.status}`
  err.googleMessage = text || undefined
  return err
}

/**
 * Запрос к модели с автоматическим переходом на следующую модель из списка, если текущая
 * отключена (404). Возвращает успешный ответ или бросает GeminiError.
 */
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Запрос с запасными вариантами:
 * - модель перегружена (503 «high demand») — ещё одна попытка через паузу, потом следующая модель;
 * - лимит конкретной модели (429) или модель недоступна (404) — сразу следующая модель;
 * - неверный ключ и плохой запрос — ошибка сразу (другая модель тут не поможет).
 * Если не помогло ничего, наружу уходит самая содержательная ошибка (перегрузка/лимит, а не 404).
 */
async function callModel(suffix: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const order = [workingModel, ...GEMINI_MODELS.filter((m) => m !== workingModel)]
  let lastError: GeminiError = new GeminiError('model')
  for (const model of order) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await request(`${API}/${model}${suffix}`, init, timeoutMs)
      if (res.ok) {
        workingModel = model
        return res
      }
      const err = await errorFromResponse(res)
      if (err.kind === 'auth' || err.kind === 'bad-response') throw err
      if (err.kind !== 'model' || lastError.kind === 'model') lastError = err
      if (err.kind !== 'server') break
      if (attempt === 0) await sleep(1500)
    }
  }
  throw lastError
}

/** Сгенерировать подтемы с контентом. Бросает GeminiError при любой проблеме. */
export interface OutlineItem {
  title: string
  focus: string
}

/** Один запрос generateContent с JSON-схемой; возвращает текст ответа. */
async function generateJSON(key: string, prompt: string, schema: object, maxTokens: number, timeoutMs: number): Promise<string> {
  const res = await callModel(
    ':generateContent',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: schema,
          temperature: 0.7,
          // Короткое «размышление»: ответ в разы быстрее, качество для учебного JSON то же.
          thinkingConfig: FAST_THINKING,
          maxOutputTokens: maxTokens,
        },
      }),
    },
    timeoutMs,
  )
  try {
    const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] }
    return data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? ''
  } catch {
    throw new GeminiError('bad-response')
  }
}

const parseJSON = (text: string): unknown => {
  try {
    return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ''))
  } catch {
    throw new GeminiError('bad-response')
  }
}

/** Шаг 1: план курса — названия подтем (быстро, несколько секунд). */
export async function generateOutline(req: CourseRequest, apiKey: string): Promise<OutlineItem[]> {
  const key = apiKey.trim()
  if (!key) throw new GeminiError('no-key')
  const text = await generateJSON(key, outlinePrompt(req), OUTLINE_SCHEMA, 4096, OUTLINE_TIMEOUT_MS)
  return parseOutline(parseJSON(text), req.count)
}

/** Проверка плана курса от любой модели. */
export function parseOutline(value: unknown, count: number): OutlineItem[] {
  const list = (value as { subtopics?: unknown })?.subtopics
  if (!Array.isArray(list)) throw new GeminiError('bad-response')
  const out = list
    .map((x) => x as Record<string, unknown>)
    .map((x) => ({
      title: typeof x.title === 'string' ? x.title.replace(/\s+/g, ' ').trim().slice(0, 60) : '',
      focus: typeof x.focus === 'string' ? x.focus.replace(/\s+/g, ' ').trim().slice(0, 240) : '',
    }))
    .filter((x) => x.title)
    .slice(0, Math.max(count + 2, 3))
  if (out.length < 2) throw new GeminiError('bad-response')
  return out
}

/** Шаг 2: содержимое одной подтемы по плану. Подтемы можно генерировать параллельно. */
export async function generateSubtopic(req: CourseRequest, plan: OutlineItem[], index: number, apiKey: string): Promise<SubtopicContent> {
  const key = apiKey.trim()
  if (!key) throw new GeminiError('no-key')
  const text = await generateJSON(key, subtopicPrompt(req, plan, index), SUBTOPIC_SCHEMA, 16384, SUBTOPIC_TIMEOUT_MS)
  const content = sanitizeContent(parseJSON(text), `ai${Date.now().toString(36)}-${index}`)
  if (!content) throw new GeminiError('bad-response')
  return content
}

/**
 * ok — ключ работает; busy — ключ принят, но все модели перегружены или упёрлись в лимит;
 * иначе — ошибка с точным текстом от Google.
 */
export type KeyCheck = { ok: true; model: string } | { ok: false; busy: boolean; message: string }

/**
 * Проверка ключа настоящим запросом генерации (а не только чтением списка моделей).
 * При ошибке возвращает точный текст ошибки от Google API.
 */
export async function checkApiKey(apiKey: string): Promise<KeyCheck> {
  const key = apiKey.trim()
  if (!key) return { ok: false, busy: false, message: L('Вставь ключ в поле выше.', 'Встав ключ у поле вище.') }
  try {
    const res = await callModel(
      ':generateContent',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: 'Відповідай одним словом: так' }] }],
          generationConfig: { maxOutputTokens: 512, thinkingConfig: FAST_THINKING },
        }),
      },
      CHECK_TIMEOUT_MS,
    )
    await res.json().catch(() => null)
    return { ok: true, model: workingModel }
  } catch (e) {
    const err = e instanceof GeminiError ? e : new GeminiError('network')
    return { ok: false, busy: err.kind === 'server' || err.kind === 'quota', message: googleErrorText(err) }
  }
}

/** Текст ошибки для человека: как его прислал Google, а если ответа не было — причина со стороны сети. */
export function googleErrorText(e: GeminiError): string {
  if (e.googleMessage) return `${e.googleStatus ? `${e.googleStatus}: ` : ''}${e.googleMessage}`
  if (e.kind === 'timeout') return L('Google API не ответил вовремя. Проверь интернет и попробуй ещё раз.', 'Google API не відповів вчасно. Перевір інтернет і спробуй ще раз.')
  if (e.kind === 'network') return `${L('Нет связи с Google API', 'Немає зв’язку з Google API')}${e.message && e.message !== 'network' ? ` (${e.message})` : ''}.`
  return describeGeminiError(e)
}

// ---------- чат «Спросить репетитора» ----------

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
  /** «Объясни ещё проще» */
  simpler?: boolean
}

const TONE_RULES: Record<Tone, string> = {
  tutor: 'Ти — доброзичливий репетитор: зрозуміло, структуровано, по суті, теплим тоном.',
  gossip:
    'Ти — подруга, яка переказує тему «на мемах і плітках»: жваво, з гумором і простими порівняннями, але без грубощів, емодзі й без спотворення фактів.',
}

/** Правила и контекст репетитора — одинаковые для Claude и Gemini. */
export function tutorRules(req: TutorRequest): string {
  const context = [
    `Курс: «${req.courseTitle}». Підтема: «${req.subtopicTitle}». Слайд: «${req.step.title}».`,
    `Пояснення на слайді: ${req.step.tutor}`,
    `Нотатки: ${req.step.tutorNotes.join(' ')}`,
  ].join('\n')
  return `${TONE_RULES[req.tone]} ${UKRAINIAN_RULE} Відповідай ВИКЛЮЧНО українською, навіть якщо учень пише російською: 2–5 цілих речень, без markdown-розмітки. Спирайся на контекст слайда; якщо запитання не по темі — м’яко поверни до неї.\n\n${context}`
}

export const tutorQuestion = (req: TutorRequest) =>
  req.simpler ? 'Поясни цей слайд ще простіше: як для п’ятикласника, з одним побутовим порівнянням.' : req.question

/** Убрать markdown из ответа репетитора. */
export const cleanTutorText = (text: string) => text.replace(/[*_#`]+/g, '').trim().slice(0, 1500)

/** Короткий ответ репетитора по текущему слайду. Бросает GeminiError. */
export async function askTutor(req: TutorRequest, apiKey: string): Promise<string> {
  const key = apiKey.trim()
  if (!key) throw new GeminiError('no-key')
  const ask = tutorQuestion(req)
  const contents = [
    ...req.history.slice(-6).map((t) => ({ role: t.role === 'user' ? 'user' : 'model', parts: [{ text: t.text }] })),
    { role: 'user', parts: [{ text: ask }] },
  ]
  const res = await callModel(
    ':generateContent',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: {
          parts: [
            {
              text: tutorRules(req),
            },
          ],
        },
        contents,
        generationConfig: { temperature: 0.6, maxOutputTokens: 2048, thinkingConfig: FAST_THINKING },
      }),
    },
    TUTOR_TIMEOUT_MS,
  )
  try {
    const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] }
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim()
    if (!text) throw new GeminiError('bad-response')
    return cleanTutorText(text)
  } catch (e) {
    throw e instanceof GeminiError ? e : new GeminiError('bad-response')
  }
}

// ─── Материалы: видео, фото, YouTube, ссылки → подробный текстовый конспект ───

const DEFAULT_MIME: Partial<Record<MaterialKind, string>> = {
  pdf: 'application/pdf',
  image: 'image/jpeg',
  video: 'video/mp4',
  audio: 'audio/mpeg',
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const url = String(reader.result)
      resolve(url.slice(url.indexOf(',') + 1))
    }
    reader.onerror = () => reject(new GeminiError('bad-response', L('Не удалось прочитать файл', 'Не вдалося прочитати файл')))
    reader.readAsDataURL(file)
  })
}

const DIGEST_PROMPT = (title: string, links: string[]) =>
  [
    `Ти допомагаєш учневі підготуватися з теми «${title}». Вище й нижче — його навчальні матеріали: файли, відео${links.length ? ', посилання' : ''}.`,
    'Вивчи їх повністю і напиши докладний навчальний конспект УКРАЇНСЬКОЮ мовою — усе, що в них пояснюється, без пропусків важливого.',
    UKRAINIAN_RULE,
    'Формат: заголовок кожного розділу на окремому рядку; під ним 3–8 цілих речень. Визначення пиши у вигляді «Термін — це …».',
    'Зберігай точні дати, числа, формули, імена й приклади з матеріалів. Нічого не вигадуй і не додавай від себе.',
    'Якщо матеріал — гра чи інтерактив, опиши, які знання і правила в ньому перевіряються. Якщо якийсь матеріал відкрити не вдалося, просто пропусти його.',
    ...(links.length ? ['', 'Посилання:', ...links] : []),
  ].join('\n')

export interface DigestResult {
  /** Конспект по всем материалам, которые удалось изучить */
  text: string
  /** Сколько материалов изучить не удалось */
  failed: number
  /** Первая ошибка — для подсказки ученику */
  error?: GeminiError
}

/** Один запрос «посмотри материалы и напиши конспект». */
async function digestPart(parts: Record<string, unknown>[], links: string[], title: string, key: string): Promise<string> {
  const body = (withTools: boolean) =>
    JSON.stringify({
      contents: [{ role: 'user', parts: [...parts, { text: DIGEST_PROMPT(title, links) }] }],
      ...(withTools ? { tools: [{ url_context: {} }] } : {}),
      generationConfig: { temperature: 0.3, maxOutputTokens: 16384 },
    })
  const send = async (withTools: boolean) => {
    const res = await callModel(
      ':generateContent',
      { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: body(withTools) },
      DIGEST_TIMEOUT_MS,
    )
    let text = ''
    try {
      const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] }
      text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? ''
    } catch {
      throw new GeminiError('bad-response')
    }
    if (!text.trim()) throw new GeminiError('bad-response')
    return text.trim()
  }
  if (links.length === 0) return send(false)
  try {
    return await send(true)
  } catch (e) {
    // Инструмент чтения ссылок недоступен — пробуем без него.
    if (e instanceof GeminiError && (e.kind === 'bad-response' || e.kind === 'server')) return send(false)
    throw e
  }
}

/**
 * Изучить материалы, которые браузер прочитать не может (видео, аудио, фото, сканы, YouTube, сайты),
 * и написать по ним конспект. Gemini принимает только одно видео YouTube на запрос, поэтому
 * каждое видео идёт отдельным запросом (параллельно), а файлы и ссылки — одним общим.
 * Неудача одного материала не ломает остальные. Бросает GeminiError, только если не вышло ничего.
 */
export async function digestMaterials(items: MaterialItem[], title: string, apiKey: string): Promise<DigestResult> {
  const key = apiKey.trim()
  if (!key) throw new GeminiError('no-key')

  const jobs: { count: number; run: () => Promise<string> }[] = []
  for (const m of items) {
    if (m.kind === 'youtube' && m.url) {
      const url = m.url
      jobs.push({ count: 1, run: () => digestPart([{ fileData: { fileUri: url } }], [], title, key) })
    }
  }
  const files = items.filter((m) => m.kind !== 'youtube' && m.kind !== 'link' && m.file)
  const links = items.filter((m) => m.kind === 'link' && m.url).map((m) => m.url!)
  if (files.length || links.length) {
    jobs.push({
      count: files.length + links.length,
      run: async () => {
        const parts: Record<string, unknown>[] = []
        for (const m of files) {
          parts.push({
            inlineData: { mimeType: m.mime || m.file!.type || DEFAULT_MIME[m.kind] || 'application/octet-stream', data: await fileToBase64(m.file!) },
          })
        }
        return digestPart(parts, links, title, key)
      },
    })
  }
  if (jobs.length === 0) return { text: '', failed: 0 }

  const results = await Promise.allSettled(jobs.map((j) => j.run()))
  const texts: string[] = []
  let failed = 0
  let error: GeminiError | undefined
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') texts.push(r.value)
    else {
      failed += jobs[i].count
      error ??= r.reason instanceof GeminiError ? r.reason : new GeminiError('bad-response')
    }
  })
  if (texts.length === 0) throw error ?? new GeminiError('bad-response')
  return { text: texts.join('\n\n'), failed, error }
}
