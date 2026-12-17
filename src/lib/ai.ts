import { useSyncExternalStore } from 'react'
import type { SubtopicContent } from './content/types'
import { callClaude, ClaudeApiError, describeClaudeApiError, fileToBase64, type ContentBlock } from './anthropic'
import { L } from './i18n'
import type { MaterialItem } from './materials/types'
import {
  BadResponseError,
  cleanTutorText,
  DIGEST_PROMPT,
  outlinePrompt,
  parseModelJSON,
  parseOutline,
  parseSubtopic,
  boardPrompt,
  drillPrompt,
  FINAL_TITLE,
  outlineCount,
  tutorQuestion,
  tutorRules,
  type CourseRequest,
  type OutlineItem,
  type TutorRequest,
} from './prompts'
import { getAppState } from './store'

/**
 * Кто пишет курсы и отвечает в чате — всегда Claude, двумя путями:
 * - 'app': Cloudo открыт внутри Claude (claude.ai или приложение) — запросы идут с лимитов
 *   самого ученика, ключ не нужен (возможность `sample` артефакта);
 * - 'api': на обычном сайте — Claude API по ключу ученика (sk-ant-…).
 */
export type Engine = 'app' | 'api'

/** Ссылка на Cloudo внутри Claude. */
export const CLAUDE_APP_URL = 'https://claude.ai/artifact/Cd153yZaKMrjVY2uQamt25'

const OUTLINE_TIMEOUT_MS = 90_000
const SUBTOPIC_TIMEOUT_MS = 240_000
const TUTOR_TIMEOUT_MS = 90_000
const DIGEST_TIMEOUT_MS = 240_000

// ---------- Claude внутри claude.ai ----------

type SampleOptions = {
  modelTier?: 'quick' | 'default' | 'complex'
  effort?: 'low' | 'medium' | 'high'
  cache?: boolean
  images?: Blob[]
}
interface SampleFn {
  (
    input: string | { role: 'user' | 'assistant'; content: string }[],
    opts?: SampleOptions,
  ): Promise<{ text: string; truncated: boolean }>
  json<T = unknown>(input: string, opts?: SampleOptions): Promise<T>
}

/** Ошибка вызова Claude внутри claude.ai: код из среды артефакта. */
export class AppClaudeError extends Error {
  code: string
  constructor(code: string, message = code) {
    super(message)
    this.code = code
  }
}

let samplePromise: Promise<SampleFn | null> | null = null
type Availability = 'checking' | 'yes' | 'no'
let availability: Availability = 'checking'
const listeners = new Set<() => void>()

/** Функция `sample` среды Claude или null, если Cloudo открыт не внутри Claude. */
export function getClaudeSample(): Promise<SampleFn | null> {
  if (samplePromise) return samplePromise
  const runtime = (window as unknown as { claude?: { use(name: string): Promise<unknown> } }).claude
  samplePromise =
    typeof runtime?.use === 'function'
      ? runtime.use('sample').then(
          (s) => (typeof s === 'function' ? (s as SampleFn) : null),
          () => null,
        )
      : Promise.resolve(null)
  void samplePromise.then((s) => {
    availability = s ? 'yes' : 'no'
    listeners.forEach((l) => l())
  })
  return samplePromise
}

export const claudeAvailability = (): Availability => availability
function subscribeClaude(listener: () => void): () => void {
  listeners.add(listener)
  void getClaudeSample()
  return () => listeners.delete(listener)
}
/** React-хук: открыт ли Cloudo внутри Claude ('checking' пока среда отвечает). */
export function useClaudeAvailability(): Availability {
  return useSyncExternalStore(subscribeClaude, claudeAvailability)
}

const asAppError = (e: unknown): AppClaudeError => {
  const err = e as { code?: unknown; message?: unknown } | undefined
  return new AppClaudeError(
    typeof err?.code === 'string' ? err.code : 'upstream_error',
    typeof err?.message === 'string' ? err.message : '',
  )
}

async function appText(input: Parameters<SampleFn>[0], opts: SampleOptions): Promise<string> {
  const sample = await getClaudeSample()
  if (!sample) throw new AppClaudeError('not_available')
  try {
    const { text, truncated } = await sample(input, opts)
    if (truncated) throw new AppClaudeError('bad_response')
    return text
  } catch (e) {
    throw e instanceof AppClaudeError ? e : asAppError(e)
  }
}

// ---------- Выбор пути ----------

/** Внутри Claude — его лимиты (ключ не нужен); на обычном сайте — Claude API по ключу. */
export async function activeEngine(): Promise<Engine | null> {
  if (await getClaudeSample()) return 'app'
  return getAppState().settings.apiKey ? 'api' : null
}

/** Синхронная оценка для интерфейса (когда ответ среды уже известен). */
export function engineNow(): Engine | null {
  if (availability === 'yes') return 'app'
  return getAppState().settings.apiKey ? 'api' : null
}

async function ask(engine: Engine, prompt: string, maxTokens: number, timeoutMs: number): Promise<string> {
  if (engine === 'app') return appText(prompt, { modelTier: 'default' })
  return callClaude(getAppState().settings.apiKey, { messages: [{ role: 'user', content: prompt }], maxTokens, timeoutMs })
}

/**
 * План занятий по дням. Одно занятие (проверка сегодня или завтра) — без запроса к ИИ:
 * вся тема целиком. Иначе Claude сам решает, на сколько дней (от 2 до req.count) разложить тему.
 */
export async function generateOutline(engine: Engine, req: CourseRequest): Promise<OutlineItem[]> {
  const count = outlineCount(req.count)
  if (count === 1) {
    const topic = req.title.includes(':') ? req.title.slice(req.title.indexOf(':') + 1).trim() : req.title.trim()
    return [{ title: (topic || req.title).slice(0, 60), focus: 'Уся тема за одне заняття.' }]
  }
  const plan = parseOutline(
    await askJSON(engine, outlinePrompt(req), 2000, OUTLINE_TIMEOUT_MS),
    count,
  ).slice(0, count)
  if (plan.length < 2) throw new BadResponseError()
  if (plan.length >= 3) plan[plan.length - 1] = { ...plan[plan.length - 1], title: FINAL_TITLE }
  return plan
}

/** Один запрос с JSON-ответом; сломанный или обрезанный ответ — ещё одна попытка. */
async function askJSON(engine: Engine, prompt: string, maxTokens: number, timeoutMs: number): Promise<Record<string, unknown>> {
  let last: unknown
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const value = parseModelJSON(await ask(engine, prompt, maxTokens, timeoutMs))
      if (value && typeof value === 'object') return value as Record<string, unknown>
      last = new BadResponseError()
    } catch (e) {
      last = e
      if (isFatalAiError(e)) break
    }
  }
  throw last
}

/**
 * Урок подтемы — двумя параллельными запросами: доска (объяснения + SVG-схемы) и закрепление
 * (карточки, тест, практика). Так каждый ответ вдвое короче: быстрее и без обрезанного JSON.
 */
export async function generateSubtopic(
  engine: Engine,
  req: CourseRequest,
  plan: OutlineItem[],
  index: number,
): Promise<SubtopicContent> {
  const [board, drill] = await Promise.allSettled([
    askJSON(engine, boardPrompt(req, plan, index), 10_000, SUBTOPIC_TIMEOUT_MS),
    askJSON(engine, drillPrompt(req, plan, index), 6_000, SUBTOPIC_TIMEOUT_MS),
  ])
  if (board.status === 'rejected') throw board.reason
  const extra = drill.status === 'fulfilled' ? drill.value : {}
  // Закрепление не пришло — карточки «заголовок слайда → объяснение», тест и практику доберёт ensureFull.
  const steps = Array.isArray(board.value.steps) ? (board.value.steps as Record<string, unknown>[]) : []
  const cards = Array.isArray(extra.cards)
    ? extra.cards
    : steps
        .filter((st) => typeof st?.title === 'string' && typeof st?.explanation === 'string')
        .map((st) => ({ q: st.title, a: st.explanation }))
  return parseSubtopic({ ...extra, steps, cards }, `ai${Date.now().toString(36)}-${index}`)
}

export async function askTutor(engine: Engine, req: TutorRequest): Promise<string> {
  const history = req.history
    .slice(-6)
    .map((t) => ({ role: t.role === 'user' ? ('user' as const) : ('assistant' as const), content: t.text }))
  let text: string
  if (engine === 'app') {
    text = await appText(
      [{ role: 'user', content: tutorRules(req) }, ...history, { role: 'user', content: tutorQuestion(req) }],
      {
        modelTier: 'default',
        effort: 'low',
        cache: false,
      },
    )
  } else {
    // История должна начинаться с реплики ученика.
    const turns = history[0]?.role === 'assistant' ? history.slice(1) : history
    text = await callClaude(getAppState().settings.apiKey, {
      system: tutorRules(req),
      messages: [...turns, { role: 'user', content: tutorQuestion(req) }],
      maxTokens: 1200,
      timeoutMs: TUTOR_TIMEOUT_MS,
    })
  }
  const clean = cleanTutorText(text)
  if (!clean) throw new BadResponseError()
  return clean
}

/** Что из материалов Claude может прочитать сам: фото (оба пути) и PDF-сканы (только API). */
export function canReadMaterial(m: MaterialItem, engine: Engine | null): boolean {
  if (!engine) return false
  if (m.kind === 'image') return true
  return m.kind === 'pdf' && engine === 'api'
}

/**
 * Пересказ фото и сканов через Claude. Возвращает конспект и сколько материалов
 * прочитать не удалось. Не бросает: курс собирается и без них.
 */
export async function digestMaterials(
  items: MaterialItem[],
  title: string,
  engine: Engine,
): Promise<{ text: string; failed: number; error?: unknown }> {
  const readable = items.filter((m) => m.file && canReadMaterial(m, engine))
  let failed = items.length - readable.length
  if (!readable.length) return { text: '', failed }
  try {
    if (engine === 'app') {
      const text = await appText(DIGEST_PROMPT(title), { modelTier: 'default', images: readable.map((m) => m.file!) })
      return { text: text.trim(), failed }
    }
    const blocks: ContentBlock[] = []
    for (const m of readable) {
      const data = await fileToBase64(m.file!)
      blocks.push(
        m.kind === 'pdf'
          ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data } }
          : { type: 'image', source: { type: 'base64', media_type: m.file!.type || 'image/jpeg', data } },
      )
    }
    blocks.push({ type: 'text', text: DIGEST_PROMPT(title) })
    const text = await callClaude(getAppState().settings.apiKey, {
      messages: [{ role: 'user', content: blocks }],
      maxTokens: 8000,
      timeoutMs: DIGEST_TIMEOUT_MS,
    })
    return { text: text.trim(), failed }
  } catch (error) {
    failed += readable.length
    return { text: '', failed, error }
  }
}

/** Понятное описание ошибки. */
export function describeAiError(e: unknown): string {
  if (e instanceof ClaudeApiError) return describeClaudeApiError(e)
  if (e instanceof BadResponseError) return L('Claude вернул неполный ответ', 'Claude повернув неповну відповідь')
  const code = e instanceof AppClaudeError ? e.code : 'upstream_error'
  switch (code) {
    case 'not_available':
      return L(
        'Claude недоступен: нужен ключ Claude API или Knowex, открытый в Claude',
        'Claude недоступний: потрібен ключ Claude API або Knowex, відкритий у Claude',
      )
    case 'not_granted':
      return L('Ты не разрешила Knowex обращаться к Claude', 'Ти не дозволила Knowex звертатися до Claude')
    case 'rate_limited':
      return L('Лимит Claude на сейчас исчерпан — попробуй позже', 'Ліміт Claude наразі вичерпано — спробуй пізніше')
    case 'session_expired':
      return L('Нужно заново войти в Claude', 'Потрібно знову увійти в Claude')
    case 'sampling_disabled':
      return L('Claude недоступен для этого аккаунта', 'Claude недоступний для цього акаунта')
    case 'invalid_json':
    case 'bad_response':
    case 'empty_completion':
      return L('Claude вернул неполный ответ', 'Claude повернув неповну відповідь')
    case 'refused':
      return L('Claude отказался отвечать на этот запрос', 'Claude відмовився відповідати на цей запит')
    default:
      return L('Нет связи с Claude', 'Немає зв’язку з Claude')
  }
}

/** Ошибка, после которой дальше пробовать бессмысленно (ключ, лимит, запрет). */
export function isFatalAiError(e: unknown): boolean {
  if (e instanceof ClaudeApiError) return e.kind === 'auth' || e.kind === 'quota' || e.kind === 'no-key'
  if (e instanceof AppClaudeError)
    return ['not_granted', 'rate_limited', 'session_expired', 'sampling_disabled', 'not_available'].includes(e.code)
  return false
}
