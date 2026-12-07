import { L } from './i18n'

/**
 * Claude API (Anthropic) напрямую из браузера. Ключ ученика хранится только в его
 * localStorage и уходит только на api.anthropic.com.
 * claude-sonnet-4-20250514 выведена из оборота (июнь 2026), поэтому основная модель —
 * claude-sonnet-5-5; если её нет (404) или она перегружена, запрос уходит на запасную.
 */

const API = 'https://api.anthropic.com/v1/messages'
export const CLAUDE_MODELS = ['claude-sonnet-5-5', 'claude-opus-5-5'] as const
export const CLAUDE_MODEL = CLAUDE_MODELS[0]
let workingModel: string = CLAUDE_MODEL

export type ClaudeApiErrorKind =
  'no-key' | 'auth' | 'quota' | 'overloaded' | 'network' | 'timeout' | 'bad-response' | 'model' | 'request'

export class ClaudeApiError extends Error {
  kind: ClaudeApiErrorKind
  /** Тип и текст ошибки ровно так, как их вернул Claude API */
  apiType?: string
  apiMessage?: string
  constructor(kind: ClaudeApiErrorKind, message?: string) {
    super(message ?? kind)
    this.kind = kind
  }
}

/** Понятная причина для ученика. */
export function describeClaudeApiError(e: ClaudeApiError): string {
  switch (e.kind) {
    case 'no-key':
      return L('Ключ Claude API не добавлен', 'Ключ Claude API не додано')
    case 'auth':
      return L('Claude не принял ключ — проверь его в Настройках', 'Claude не прийняв ключ — перевір його в Налаштуваннях')
    case 'quota':
      return L('Лимит Claude API исчерпан или закончился баланс', 'Ліміт Claude API вичерпано або закінчився баланс')
    case 'overloaded':
      return L(
        'Серверы Claude сейчас перегружены — попробуй через пару минут',
        'Сервери Claude зараз перевантажені — спробуй за кілька хвилин',
      )
    case 'timeout':
      return L('Claude слишком долго не отвечал', 'Claude занадто довго не відповідав')
    case 'bad-response':
      return L('Claude вернул неполный ответ', 'Claude повернув неповну відповідь')
    case 'model':
      return L('Модель Claude сейчас недоступна', 'Модель Claude зараз недоступна')
    case 'request':
      return e.apiMessage ?? L('Claude отклонил запрос', 'Claude відхилив запит')
    default:
      return L('Нет связи с Claude API', 'Немає зв’язку з Claude API')
  }
}

/** Текст ошибки «как прислал Claude API» — для проверки ключа. */
export function apiErrorText(e: ClaudeApiError): string {
  if (e.apiMessage) return `${e.apiType ? `${e.apiType}: ` : ''}${e.apiMessage}`
  return describeClaudeApiError(e)
}

async function errorFromResponse(res: Response): Promise<ClaudeApiError> {
  let type = ''
  let text = ''
  try {
    const body = (await res.json()) as { error?: { type?: string; message?: string } }
    type = body.error?.type ?? ''
    text = body.error?.message ?? ''
  } catch {
    /* тело не JSON — решаем по коду */
  }
  const kind: ClaudeApiErrorKind =
    res.status === 401 || res.status === 403
      ? 'auth'
      : res.status === 429 || /credit balance|billing/i.test(text)
        ? 'quota'
        : res.status === 529 || res.status === 503 || type === 'overloaded_error'
          ? 'overloaded'
          : res.status === 404
            ? 'model'
            : res.status >= 500
              ? 'overloaded'
              : 'request'
  const err = new ClaudeApiError(kind, `HTTP ${res.status} ${type} ${text}`)
  err.apiType = type || `HTTP ${res.status}`
  err.apiMessage = text || undefined
  return err
}

export type ContentBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; source: { type: 'base64'; media_type: string; data: string } }
  | { type: 'document'; source: { type: 'base64'; media_type: 'application/pdf'; data: string } }

export interface ClaudeMessage {
  role: 'user' | 'assistant'
  content: string | ContentBlock[]
}

interface CallOptions {
  system?: string
  messages: ClaudeMessage[]
  maxTokens: number
  timeoutMs: number
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Один запрос к модели с таймаутом. */
async function post(key: string, model: string, opts: CallOptions): Promise<Response> {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), opts.timeoutMs)
  try {
    return await fetch(API, {
      method: 'POST',
      signal: ctl.signal,
      headers: {
        'content-type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model,
        max_tokens: opts.maxTokens,
        ...(opts.system ? { system: opts.system } : {}),
        messages: opts.messages,
      }),
    })
  } catch (e) {
    throw new ClaudeApiError(ctl.signal.aborted ? 'timeout' : 'network', e instanceof Error ? e.message : undefined)
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Запрос с запасными вариантами: перегрузка — пауза и ещё попытка, затем другая модель;
 * модель не найдена — сразу другая; ключ, баланс и неверный запрос — ошибка сразу.
 * Возвращает текст ответа.
 */
export async function callClaude(apiKey: string, opts: CallOptions): Promise<string> {
  const key = apiKey.trim()
  if (!key) throw new ClaudeApiError('no-key')
  const order = [workingModel, ...CLAUDE_MODELS.filter((m) => m !== workingModel)]
  let lastError = new ClaudeApiError('model')
  for (const model of order) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await post(key, model, opts)
      if (res.ok) {
        workingModel = model
        let data: { content?: { type: string; text?: string }[]; stop_reason?: string }
        try {
          data = await res.json()
        } catch {
          throw new ClaudeApiError('bad-response')
        }
        const text = (data.content ?? [])
          .map((b) => (b.type === 'text' ? (b.text ?? '') : ''))
          .join('')
          .trim()
        if (!text) throw new ClaudeApiError('bad-response')
        if (data.stop_reason === 'max_tokens') throw new ClaudeApiError('bad-response', 'max_tokens')
        return text
      }
      const err = await errorFromResponse(res)
      if (err.kind === 'auth' || err.kind === 'quota' || err.kind === 'request') throw err
      if (err.kind !== 'model' || lastError.kind === 'model') lastError = err
      if (err.kind !== 'overloaded') break
      if (attempt === 0) await sleep(2000)
    }
  }
  throw lastError
}

export const currentModel = () => workingModel

export type KeyCheck = { ok: true; model: string } | { ok: false; busy: boolean; message: string }

/** Проверка ключа настоящим коротким запросом к Claude. */
export async function checkApiKey(apiKey: string): Promise<KeyCheck> {
  const key = apiKey.trim()
  if (!key) return { ok: false, busy: false, message: L('Вставь ключ в поле выше.', 'Встав ключ у поле вище.') }
  if (!key.startsWith('sk-ant-'))
    return {
      ok: false,
      busy: false,
      message: L('Это не ключ Claude API: он начинается с sk-ant-', 'Це не ключ Claude API: він починається з sk-ant-'),
    }
  try {
    await callClaude(key, {
      messages: [{ role: 'user', content: 'Відповідай одним словом: так' }],
      maxTokens: 16,
      timeoutMs: 45_000,
    })
    return { ok: true, model: workingModel }
  } catch (e) {
    const err = e instanceof ClaudeApiError ? e : new ClaudeApiError('network')
    return { ok: false, busy: err.kind === 'overloaded', message: apiErrorText(err) }
  }
}

/** Файл → base64 без префикса data:. */
export function fileToBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const url = String(reader.result)
      resolve(url.slice(url.indexOf(',') + 1))
    }
    reader.onerror = () => reject(new ClaudeApiError('bad-response', 'file'))
    reader.readAsDataURL(file)
  })
}
