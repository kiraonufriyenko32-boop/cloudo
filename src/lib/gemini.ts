import { sanitizeContent } from './content/validate'
import type { BoardStep, SubtopicContent, Tone } from './content/types'
import { checkTypeLabel, type CheckType, type PrepHours } from './courses'
import { daysFromToday, formatLong, type DateKey } from './dates'
import type { MaterialItem, MaterialKind } from './materials/types'

/**
 * Генерация курса через Gemini REST API (gemini-2.5-flash) со строгой JSON-схемой ответа.
 * Любая ошибка превращается в понятный GeminiError — вызывающий код уходит в демо-режим.
 */

/**
 * Модели по порядку предпочтения. gemini-2.5-flash отключена Google (октябрь 2026),
 * поэтому основная — актуальная Flash; если её когда-нибудь выведут из оборота (404),
 * запрос автоматически уйдёт на следующую.
 */
export const GEMINI_MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash'] as const
export const GEMINI_MODEL = GEMINI_MODELS[0]
/** Последняя модель, которая ответила успешно — с неё и начинаем следующий запрос. */
let workingModel: string = GEMINI_MODEL
const API = 'https://generativelanguage.googleapis.com/v1beta/models'
const GENERATE_TIMEOUT_MS = 90_000
const CHECK_TIMEOUT_MS = 15_000
const DIGEST_TIMEOUT_MS = 150_000
/** Сколько текста материалов уходит в промпт курса */
export const NOTES_PROMPT_MAX = 30_000

export type GeminiErrorKind = 'no-key' | 'auth' | 'quota' | 'network' | 'timeout' | 'bad-response' | 'server' | 'model'

export class GeminiError extends Error {
  kind: GeminiErrorKind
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
      return 'Ключ Gemini API не добавлен'
    case 'auth':
      return 'Gemini не принял ключ — проверь его в Настройках'
    case 'quota':
      return 'Лимит запросов Gemini исчерпан, попробуй позже'
    case 'timeout':
      return 'Gemini слишком долго не отвечал'
    case 'bad-response':
      return 'Gemini вернул неполный ответ'
    case 'server':
      return 'Сервер Gemini временно недоступен'
    case 'model':
      return 'Модель Gemini сейчас недоступна'
    default:
      return 'Нет связи с Gemini'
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

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    subtopics: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          title: STR,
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
        required: ['title', 'steps', 'cards', 'quiz', 'practice'],
      },
    },
  },
  required: ['subtopics'],
}

function buildPrompt(req: CourseRequest): string {
  const days = Math.max(1, daysFromToday(req.examDate))
  const hours = req.prepHours ? (req.prepHours === 4 ? '4 и больше часов' : `${req.prepHours} ч`) : null
  const depth =
    req.targetGrade >= 10
      ? 'Ученик метит на высокий балл: объясняй глубоко, с тонкостями и типичными ловушками.'
      : req.targetGrade >= 7
        ? 'Ученик хочет уверенный средний-высокий балл: чётко, по делу, ключевые факты и примеры.'
        : 'Ученику важно понять базу: только самое главное, простыми словами, без перегруза.'

  return [
    'Ты — методист образовательного приложения Cloudo. Составь учебный маршрут на русском языке.',
    '',
    `Тема: «${req.title}».`,
    `Проверка: ${checkTypeLabel(req.checkType)}, ${formatLong(req.examDate)} (через ${days} дн.).${hours ? ` Времени на подготовку: ${hours}.` : ''}`,
    `Цель: ${req.targetGrade} из 12. ${depth}`,
    '',
    `Сделай ровно ${req.count} подтем в логичном порядке. Последняя подтема — итоговое повторение в формате «${checkTypeLabel(req.checkType)}».`,
    'Для каждой подтемы:',
    '- title — короткое название (2–5 слов);',
    '- steps — 3 шага объяснения для интерактивной доски (можно 4, если тема сложная). В каждом шаге:',
    '  • title — заголовок шага (до 6 слов);',
    '  • tutor — объяснение «дружелюбного репетитора»: понятно, структурно, по делу, 2–4 предложения;',
    '  • gossip — то же содержание «на мемах и сплетнях»: живо, с юмором, как подруга пересказывает простыми словами, 2–4 предложения, без грубостей и эмодзи;',
    '  • tutorNotes и gossipNotes — по 1–2 коротких рукописных заметки на полях (до 40 символов);',
    '  • shapes — 5–12 простых SVG-примитивов, которые вместе рисуют наглядную схему к шагу.',
    '- cards — 4–5 флеш-карт: q — вопрос, a — короткий точный ответ.',
    '- quiz — 3–4 вопроса мини-теста: q — вопрос, options — ровно 4 разных варианта, correct — индекс правильного (0–3, ставь правильный на разные позиции), why — почему ответ верный (1–2 предложения), trap — в чём ловушка самого коварного неверного варианта.',
    '- practice — 2–3 задания «Собери мысль»: text — одно-два предложения-правила, где 1–2 ключевых слова взяты в двойные квадратные скобки, например «Клетки открыл [[Гук]] в [[1665]] году»; distractors — 2 правдоподобных лишних слова той же формы.',
    '',
    'Правила для shapes. Холст 400×260, начало координат — левый верхний угол, держись в пределах 16..384 по x и 20..244 по y.',
    '  circle: центр (x,y), радиус r. ellipse: центр (x,y), полуоси w и h. rect: левый верхний угол (x,y), размер w×h, скругление r.',
    '  line и arrow: от (x,y) до (x2,y2). curve: дуговая стрелка от (x,y) до (x2,y2), r — изгиб от -60 до 60. arc — такая же дуга без наконечника.',
    '  text: короткая подпись до 20 символов, (x,y) — центр базовой линии; подписи не должны налезать на фигуры и друг на друга.',
    '  dot: точка (x,y). color: sky, deep, ink, muted, coral, mint или amber. fill: true — мягкая заливка.',
    'Схема должна действительно объяснять шаг: строение, процесс, сравнение, лента времени или цепочка причин.',
    '',
    'Все факты, даты, формулы и определения должны быть точными. Не выдумывай. Ответ — только JSON по схеме.',
    ...(req.notes
      ? [
          '',
          'ВАЖНО: ученик прислал свои материалы (конспект, параграф, презентации, пересказ видео и ссылок). Строй подтемы, объяснения, карточки, тест и задания СТРОГО по ним:',
          'не добавляй фактов, которых в них нет; подтемы называй по их разделам. Если в материалах есть ошибка — не повторяй её молча, а мягко поправь в объяснении.',
          '--- МАТЕРИАЛЫ ---',
          req.notes.slice(0, NOTES_PROMPT_MAX),
          '--- КОНЕЦ МАТЕРИАЛОВ ---',
        ]
      : []),
  ].join('\n')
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
  let message = ''
  try {
    const body = (await res.json()) as { error?: { message?: string; status?: string } }
    message = `${body.error?.status ?? ''} ${body.error?.message ?? ''}`
  } catch {
    /* тело не JSON — решаем по коду */
  }
  const keyProblem = /api[ _-]?key|API_KEY|PERMISSION_DENIED|UNAUTHENTICATED|ACCESS_TOKEN/i.test(message)
  if (res.status === 401 || res.status === 403 || (res.status === 400 && keyProblem)) return new GeminiError('auth', message)
  if (res.status === 429) return new GeminiError('quota', message)
  if (res.status === 404) return new GeminiError('model', message)
  if (res.status >= 500) return new GeminiError('server', message)
  return new GeminiError('bad-response', `HTTP ${res.status} ${message}`)
}

/**
 * Запрос к модели с автоматическим переходом на следующую модель из списка, если текущая
 * отключена (404). Возвращает успешный ответ или бросает GeminiError.
 */
async function callModel(suffix: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const order = [workingModel, ...GEMINI_MODELS.filter((m) => m !== workingModel)]
  let lastError: GeminiError = new GeminiError('model')
  for (const model of order) {
    const res = await request(`${API}/${model}${suffix}`, init, timeoutMs)
    if (res.ok) {
      workingModel = model
      return res
    }
    lastError = await errorFromResponse(res)
    if (lastError.kind !== 'model') throw lastError
  }
  throw lastError
}

/** Сгенерировать подтемы с контентом. Бросает GeminiError при любой проблеме. */
export async function generateCourse(req: CourseRequest, apiKey: string): Promise<GeneratedSubtopic[]> {
  const key = apiKey.trim()
  if (!key) throw new GeminiError('no-key')

  const res = await callModel(
    ':generateContent',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: buildPrompt(req) }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
          temperature: 0.7,
          maxOutputTokens: 32768,
        },
      }),
    },
    GENERATE_TIMEOUT_MS,
  )

  let text = ''
  try {
    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[]
    }
    text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? ''
  } catch {
    throw new GeminiError('bad-response')
  }
  return parseCourseJSON(text, req.count)
}

/** Разбор и проверка JSON от модели. Экспортируется для тестов. */
export function parseCourseJSON(text: string, count: number): GeneratedSubtopic[] {
  let parsed: unknown
  try {
    parsed = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ''))
  } catch {
    throw new GeminiError('bad-response')
  }
  const list = (parsed as { subtopics?: unknown })?.subtopics
  if (!Array.isArray(list)) throw new GeminiError('bad-response')

  const out: GeneratedSubtopic[] = []
  list.slice(0, Math.max(count + 2, 3)).forEach((item, i) => {
    if (!item || typeof item !== 'object') return
    const raw = item as Record<string, unknown>
    const title = typeof raw.title === 'string' ? raw.title.replace(/\s+/g, ' ').trim().slice(0, 60) : ''
    const content = sanitizeContent(raw, `ai${Date.now().toString(36)}-${i}`)
    if (title && content) out.push({ title, content })
  })
  if (out.length < 2) throw new GeminiError('bad-response')
  return out
}

export type KeyCheck = 'ok' | 'invalid' | 'quota' | 'network'

/** Быстрая проверка ключа: запрос описания модели, без генерации. */
export async function checkApiKey(apiKey: string): Promise<KeyCheck> {
  const key = apiKey.trim()
  if (!key) return 'invalid'
  try {
    await callModel('', { headers: { 'x-goog-api-key': key } }, CHECK_TIMEOUT_MS)
    return 'ok'
  } catch (e) {
    const kind = e instanceof GeminiError ? e.kind : 'network'
    if (kind === 'auth') return 'invalid'
    if (kind === 'quota') return 'quota'
    return 'network'
  }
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
  tutor: 'Ты — дружелюбный репетитор: понятно, структурно, по делу, тёплым тоном.',
  gossip:
    'Ты — подруга, которая пересказывает тему «на мемах и сплетнях»: живо, с юмором и простыми сравнениями, но без грубостей, эмодзи и без искажения фактов.',
}

/** Короткий ответ репетитора по текущему слайду. Бросает GeminiError. */
export async function askTutor(req: TutorRequest, apiKey: string): Promise<string> {
  const key = apiKey.trim()
  if (!key) throw new GeminiError('no-key')
  const context = [
    `Курс: «${req.courseTitle}». Подтема: «${req.subtopicTitle}». Слайд: «${req.step.title}».`,
    `Объяснение на слайде: ${req.step.tutor}`,
    `Заметки: ${req.step.tutorNotes.join('; ')}`,
  ].join('\n')
  const ask = req.simpler
    ? 'Объясни этот слайд ещё проще: как для пятиклассника, с одним бытовым сравнением.'
    : req.question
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
              text: `${TONE_RULES[req.tone]} Отвечай по-русски, 2–5 предложений, без markdown-разметки. Опирайся на контекст слайда; если вопрос не по теме — мягко верни к ней.\n\n${context}`,
            },
          ],
        },
        contents,
        generationConfig: { temperature: 0.6, maxOutputTokens: 800 },
      }),
    },
    30_000,
  )
  try {
    const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] }
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim()
    if (!text) throw new GeminiError('bad-response')
    return text.replace(/[*_#`]+/g, '').slice(0, 1500)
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
    reader.onerror = () => reject(new GeminiError('bad-response', 'Не удалось прочитать файл'))
    reader.readAsDataURL(file)
  })
}

const DIGEST_PROMPT = (title: string, links: string[]) =>
  [
    `Ты помогаешь ученику подготовиться по теме «${title}». Выше и ниже — его учебные материалы: файлы, видео${links.length ? ', ссылки' : ''}.`,
    'Изучи их полностью и напиши подробный учебный конспект на русском языке — всё, что в них объясняется, без пропусков важного.',
    'Формат: заголовок каждого раздела на отдельной строке; под ним 3–8 предложений. Определения пиши в виде «Термин — это …».',
    'Сохраняй точные даты, числа, формулы, имена и примеры из материалов. Ничего не выдумывай и не добавляй от себя.',
    'Если материал — игра или интерактив, опиши, какие знания и правила в нём проверяются. Если какой-то материал открыть не удалось, просто пропусти его.',
    ...(links.length ? ['', 'Ссылки:', ...links] : []),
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
