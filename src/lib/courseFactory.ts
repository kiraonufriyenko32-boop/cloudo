import { courseFromNotes, notesUsable } from './content/fromNotes'
import { newId, splitTitle, type CheckType, type Course, type PrepHours } from './courses'
import type { DateKey } from './dates'
import { describeGeminiError, digestMaterials, generateOutline, generateSubtopic, GeminiError, NOTES_PROMPT_MAX } from './gemini'
import { needsGemini, usableOffline, type MaterialItem } from './materials/types'
import { buildSubtopics } from './plan'
import { getAppState } from './store'

export interface CourseDraft {
  title: string
  targetGrade: number
  checkType: CheckType
  examDate: DateKey
  prepHours: PrepHours | null
  /** Конспект пользователя (необязательно) */
  notes?: string
  /** Прочитанные файлы и ссылки с шага «Загрузи материалы» */
  materials?: MaterialItem[]
}

/** Этап сборки — для экрана генерации */
export type BuildStage = 'materials' | 'course'

/** Сколько уроков Gemini пишет до открытия курса (остальные — в фоне). */
const FIRST_LESSONS = 2

export interface CourseBuildResult {
  course: Course
  /** ai — курс собрал Gemini; demo — без ИИ (конспект или шаблон) */
  mode: 'ai' | 'demo'
  /** Почему включился демо-режим */
  reason?: string
  /** Демо-режим из-за отсутствия ключа (а не из-за ошибки) */
  noKey?: boolean
  /** Конспект был, но его не хватило для курса — использован шаблон */
  notesTooShort?: boolean
  /** Сколько материалов не удалось использовать (нет ключа или Gemini не смог их прочитать) */
  skipped?: number
  /** Почему Gemini не прочитал видео/ссылки (курс всё равно собран) */
  digestError?: string
}

/**
 * Собрать курс. С ключом — Gemini (по конспекту, если он есть). Без ключа или при ошибке —
 * демо-генератор: из конспекта, а если его нет или он слишком короткий — умный шаблон.
 * Никогда не бросает исключений: курс создаётся всегда.
 */
export async function buildCourse(draft: CourseDraft, onStage?: (stage: BuildStage) => void): Promise<CourseBuildResult> {
  const template = buildSubtopics(draft.checkType, draft.examDate, draft.prepHours)
  const items = (draft.materials ?? []).filter((m) => m.status === 'ready')
  const geminiItems = items.filter(needsGemini)
  // Всё, что браузер прочитал сам: конспект + тексты документов, презентаций и PDF.
  const localText = [draft.notes?.trim() ?? '', ...items.filter(usableOffline).map((m) => m.text!.trim())]
    .filter(Boolean)
    .join('\n\n')
    .slice(0, NOTES_PROMPT_MAX)
  let notes = localText
  let hasNotes = notes.length > 0
  const materials = items.length ? items.map((m) => ({ kind: m.kind, name: m.name })) : undefined
  const id = newId()
  const base: Omit<Course, 'subtopics'> = {
    id,
    title: draft.title,
    targetGrade: draft.targetGrade,
    checkType: draft.checkType,
    examDate: draft.examDate,
    prepHours: draft.prepHours,
    progress: 0,
    materials,
    createdAt: Date.now(),
  }

  /** Курс без ИИ: из конспекта, если получилось, иначе по шаблону. */
  const offline = (extra: Partial<CourseBuildResult>): CourseBuildResult => {
    const fromNotes = hasNotes && notesUsable(notes) ? courseFromNotes(notes, template.length, id, splitTitle(draft.title).topic ?? draft.title) : null
    if (fromNotes) {
      return {
        course: { ...base, fromNotes: true, subtopics: fromNotes.map((s) => ({ id: newId(), title: s.title, content: s.content })) },
        mode: 'demo',
        ...extra,
      }
    }
    return { course: { ...base, subtopics: template }, mode: 'demo', notesTooShort: hasNotes, ...extra }
  }

  const apiKey = getAppState().settings.apiKey
  if (!apiKey) {
    return offline({
      reason: describeGeminiError(new GeminiError('no-key')),
      noKey: true,
      skipped: geminiItems.length || undefined,
    })
  }

  // Шаг 1: Gemini смотрит видео, фото, сканы, YouTube и ссылки и пишет по ним конспект.
  let skipped = 0
  let digestError: string | undefined
  if (geminiItems.length) {
    onStage?.('materials')
    try {
      const digest = await digestMaterials(geminiItems, draft.title, apiKey)
      notes = [localText, digest.text].filter(Boolean).join('\n\n').slice(0, NOTES_PROMPT_MAX)
      hasNotes = true
      skipped = digest.failed
      if (digest.error) digestError = describeGeminiError(digest.error)
    } catch (e) {
      skipped = geminiItems.length
      digestError = describeGeminiError(e)
      // Ключ не работает — дальше пробовать бессмысленно.
      if (e instanceof GeminiError && (e.kind === 'auth' || e.kind === 'quota')) {
        return offline({ reason: digestError, skipped })
      }
    }
  }
  const extra = { skipped: skipped || undefined, digestError }

  // Шаг 2: сам маршрут.
  onStage?.('course')
  // Быстрая схема: план курса (секунды) → первые два урока параллельно → курс готов.
  // Остальные уроки дописываются в фоне (aiQueue), пока ученик проходит первые.
  try {
    const req = { ...draft, notes: hasNotes ? notes : undefined, count: template.length }
    const plan = await generateOutline(req, apiKey)
    const first = await Promise.allSettled(
      plan.slice(0, FIRST_LESSONS).map((_, i) => generateSubtopic(req, plan, i, apiKey)),
    )
    if (first[0].status === 'rejected') throw first[0].reason
    const subtopics = plan.map((p, i) => ({
      id: newId(),
      title: p.title,
      content: first[i]?.status === 'fulfilled' ? first[i].value : undefined,
    }))
    return {
      course: {
        ...base,
        fromNotes: hasNotes || undefined,
        generatedBy: 'gemini',
        subtopics,
        aiPlan: subtopics.every((st) => st.content) ? undefined : { focus: plan.map((p) => p.focus), notes: req.notes },
      },
      mode: 'ai',
      ...extra,
    }
  } catch (e) {
    return offline({ reason: describeGeminiError(e), ...extra })
  }
}
