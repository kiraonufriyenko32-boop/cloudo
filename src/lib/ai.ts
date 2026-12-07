import { useSyncExternalStore } from 'react'
import { sanitizeContent } from './content/validate'
import type { SubtopicContent } from './content/types'
import {
  askTutor as askGemini,
  cleanTutorText,
  describeGeminiError,
  generateOutline as geminiOutline,
  generateSubtopic as geminiSubtopic,
  GeminiError,
  outlinePrompt,
  parseOutline,
  subtopicPrompt,
  tutorQuestion,
  tutorRules,
  type CourseRequest,
  type OutlineItem,
  type TutorRequest,
} from './gemini'
import { L } from './i18n'
import { getAppState } from './store'

/**
 * Какая модель пишет курсы и отвечает в чате.
 * - Claude: когда Cloudo открыт внутри Claude (claude.ai или приложение) — запросы идут
 *   с лимитов самого ученика, без ключей (возможность `sample` артефакта).
 * - Gemini: когда есть ключ Gemini (например, на GitHub Pages, где Claude недоступен).
 */
export type Engine = 'claude' | 'gemini'

export const ENGINE_NAME: Record<Engine, string> = { claude: 'Claude', gemini: 'Gemini' }

/** Ссылка на Cloudo внутри Claude — там генерирует Claude. */
export const CLAUDE_APP_URL = 'https://claude.ai/artifact/Cd153yZaKMrjVY2uQamt25'

// ---------- Claude через артефакт ----------

interface SampleError {
  code: string
  message: string
  text?: string
  reason?: string
}
type SampleOptions = { modelTier?: 'quick' | 'default' | 'complex'; effort?: 'low' | 'medium' | 'high'; cache?: boolean; images?: Blob[] }
interface SampleFn {
  (input: string | { role: 'user' | 'assistant'; content: string }[], opts?: SampleOptions): Promise<{ text: string; truncated: boolean }>
  json<T = unknown>(input: string, opts?: SampleOptions): Promise<T>
}
interface ClaudeRuntime {
  use(name: string): Promise<unknown>
}

/** Ошибка вызова Claude: код из среды артефакта. */
export class ClaudeError extends Error {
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
  const runtime = (window as unknown as { claude?: ClaudeRuntime }).claude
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

/** Для интерфейса: доступен ли Claude в этом окне. */
export const claudeAvailability = (): Availability => availability
export function subscribeClaude(listener: () => void): () => void {
  listeners.add(listener)
  void getClaudeSample()
  return () => listeners.delete(listener)
}

const asClaudeError = (e: unknown): ClaudeError => {
  const err = e as Partial<SampleError> | undefined
  return new ClaudeError(typeof err?.code === 'string' ? err.code : 'upstream_error', typeof err?.message === 'string' ? err.message : '')
}

async function claudeJSON(prompt: string, opts: SampleOptions): Promise<unknown> {
  const sample = await getClaudeSample()
  if (!sample) throw new ClaudeError('not_available')
  try {
    return await sample.json(prompt, opts)
  } catch (e) {
    throw asClaudeError(e)
  }
}

/** Формат JSON для Claude (у Gemini он задаётся схемой ответа). */
const OUTLINE_FORMAT =
  '\n\nФормат відповіді — тільки JSON без пояснень: {"subtopics":[{"title":"…","focus":"…"}]}'
const SUBTOPIC_FORMAT = `

Формат відповіді — тільки один JSON-об'єкт без пояснень і без markdown:
{"steps":[{"title":"…","tutor":"…","gossip":"…","tutorNotes":["…"],"gossipNotes":["…"],"shapes":[{"kind":"rect","x":40,"y":60,"w":120,"h":50,"r":12,"color":"sky","fill":true},{"kind":"text","x":100,"y":92,"text":"…","color":"ink"},{"kind":"arrow","x":170,"y":85,"x2":230,"y2":85,"color":"deep"}]}],
 "cards":[{"q":"…","a":"…"}],
 "quiz":[{"q":"…","options":["…","…","…","…"],"correct":0,"why":"…","trap":"…"}],
 "practice":[{"text":"… [[слово]] …","distractors":["…","…"]}]}`

// ---------- Выбор модели ----------

/** Модель для новых запросов: выбранная в Настройках, если она доступна, иначе другая. */
export async function activeEngine(): Promise<Engine | null> {
  const { aiEngine, apiKey } = getAppState().settings
  const claude = await getClaudeSample()
  if (aiEngine === 'claude' && claude) return 'claude'
  if (apiKey) return 'gemini'
  return claude ? 'claude' : null
}

export async function generateOutline(engine: Engine, req: CourseRequest): Promise<OutlineItem[]> {
  if (engine === 'gemini') return geminiOutline(req, getAppState().settings.apiKey)
  return parseOutline(await claudeJSON(outlinePrompt(req) + OUTLINE_FORMAT, { modelTier: 'default', effort: 'low' }), req.count)
}

export async function generateSubtopic(engine: Engine, req: CourseRequest, plan: OutlineItem[], index: number): Promise<SubtopicContent> {
  if (engine === 'gemini') return geminiSubtopic(req, plan, index, getAppState().settings.apiKey)
  const value = await claudeJSON(subtopicPrompt(req, plan, index) + SUBTOPIC_FORMAT, { modelTier: 'default' })
  const content = sanitizeContent(value, `ai${Date.now().toString(36)}-${index}`)
  if (!content) throw new ClaudeError('bad_response')
  return content
}

export async function askTutor(engine: Engine, req: TutorRequest): Promise<string> {
  if (engine === 'gemini') return askGemini(req, getAppState().settings.apiKey)
  const sample = await getClaudeSample()
  if (!sample) throw new ClaudeError('not_available')
  const turns = [
    { role: 'user' as const, content: tutorRules(req) },
    ...req.history.slice(-6).map((t) => ({ role: t.role === 'user' ? ('user' as const) : ('assistant' as const), content: t.text })),
    { role: 'user' as const, content: tutorQuestion(req) },
  ]
  try {
    const { text } = await sample(turns, { modelTier: 'default', effort: 'low', cache: false })
    const clean = cleanTutorText(text)
    if (!clean) throw new ClaudeError('empty_completion')
    return clean
  } catch (e) {
    throw e instanceof ClaudeError ? e : asClaudeError(e)
  }
}

/** Пересказ фото и сканов через Claude (видео и ссылки Claude здесь не открывает). */
export async function describeImages(images: Blob[], title: string): Promise<string> {
  const sample = await getClaudeSample()
  if (!sample) throw new ClaudeError('not_available')
  try {
    const { text } = await sample(
      [
        `Це фото навчальних матеріалів учня з теми «${title}» (сторінки підручника, конспект, дошка).`,
        'Перепиши й структуруй УСЕ навчальне, що на них видно: заголовки розділів на окремих рядках, під ними цілі речення; визначення у вигляді «Термін — це …».',
        'Зберігай точні дати, числа, формули й імена. Пиши українською. Нічого не вигадуй.',
      ].join('\n'),
      { modelTier: 'default', images },
    )
    return text.trim()
  } catch (e) {
    throw asClaudeError(e)
  }
}

/** Понятное описание ошибки любой модели. */
export function describeAiError(e: unknown): string {
  if (e instanceof GeminiError) return describeGeminiError(e)
  const code = e instanceof ClaudeError ? e.code : 'upstream_error'
  switch (code) {
    case 'not_available':
      return L('Claude доступен, только когда Cloudo открыт в Claude', 'Claude доступний, лише коли Cloudo відкрито в Claude')
    case 'not_granted':
      return L('Ты не разрешила Cloudo обращаться к Claude', 'Ти не дозволила Cloudo звертатися до Claude')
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
  if (e instanceof GeminiError) return e.kind === 'auth' || e.kind === 'quota' || e.kind === 'no-key'
  if (e instanceof ClaudeError) return ['not_granted', 'rate_limited', 'session_expired', 'sampling_disabled', 'not_available'].includes(e.code)
  return false
}

/** React-хук: доступен ли Claude в этом окне ('checking' пока среда отвечает). */
export function useClaudeAvailability(): Availability {
  return useSyncExternalStore(subscribeClaude, claudeAvailability)
}
