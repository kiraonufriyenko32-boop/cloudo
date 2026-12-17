import { activeEngine, describeAiError, digestMaterials, generateOutline, generateSubtopic } from './ai'
import { courseFromNotes, notesUsable } from './content/fromNotes'
import { tidy } from './content/text'
import { newId, splitTitle, type CheckType, type Course, type PrepHours } from './courses'
import type { DateKey } from './dates'
import { L } from './i18n'
import { needsAI, usableOffline, type MaterialItem } from './materials/types'
import { buildSubtopics, withDays } from './plan'
import { NOTES_PROMPT_MAX } from './prompts'

export interface CourseDraft {
  title: string
  targetGrade: number
  checkType: CheckType
  examDate: DateKey
  prepHours: PrepHours | null
  /** Конспект пользователя (необязательно) */
  notes?: string
  /** Прочитанные файлы с шага «Загрузи материалы» */
  materials?: MaterialItem[]
}

/** Этап сборки — для экрана генерации */
export type BuildStage = 'materials' | 'course'

/** Сколько уроков Claude пишет до открытия курса (остальные — в фоне). */
const FIRST_LESSONS = 2

export interface CourseBuildResult {
  course: Course
  /** ai — курс собрал Claude; demo — без ИИ (конспект или шаблон) */
  mode: 'ai' | 'demo'
  /** Конспект был, но его не хватило для курса — использован шаблон */
  notesTooShort?: boolean
  /** Сколько материалов Claude не смог прочитать */
  skipped?: number
}

/**
 * Claude не справился: курс НЕ подменяется тихо демо-версией — ученик видит причину
 * и сам выбирает «Спробувати ще раз» или «Зібрати в демо-режимі».
 */
export class CourseBuildError extends Error {
  constructor(message: string) {
    super(message)
  }
}

/** Текст, который браузер прочитал сам: конспект + документы, презентации и PDF с текстом. */
function localTextOf(draft: CourseDraft): string {
  const items = (draft.materials ?? []).filter((m) => m.status === 'ready')
  return tidy(
    [draft.notes?.trim() ?? '', ...items.filter(usableOffline).map((m) => m.text!.trim())].filter(Boolean).join('\n\n'),
  ).slice(0, NOTES_PROMPT_MAX)
}

function baseOf(draft: CourseDraft, id: string): Omit<Course, 'subtopics'> {
  const items = (draft.materials ?? []).filter((m) => m.status === 'ready')
  return {
    id,
    title: draft.title,
    targetGrade: draft.targetGrade,
    checkType: draft.checkType,
    examDate: draft.examDate,
    prepHours: draft.prepHours,
    progress: 0,
    materials: items.length ? items.map((m) => ({ kind: m.kind, name: m.name })) : undefined,
    createdAt: Date.now(),
  }
}

/** Курс без ИИ: из конспекта, если получилось, иначе по шаблону. Никогда не бросает. */
export function buildDemoCourse(draft: CourseDraft): CourseBuildResult {
  const template = buildSubtopics(draft.checkType, draft.examDate, draft.prepHours)
  const notes = localTextOf(draft)
  const id = newId()
  const base = baseOf(draft, id)
  const fromNotes =
    notes && notesUsable(notes) ? courseFromNotes(notes, template.length, id, splitTitle(draft.title).topic ?? draft.title) : null
  const skipped = (draft.materials ?? []).filter(needsAI).length || undefined
  if (fromNotes) {
    return {
      course: {
        ...base,
        fromNotes: true,
        subtopics: withDays(
          fromNotes.map((s) => ({ id: newId(), title: s.title, content: s.content })),
          draft.examDate,
        ),
      },
      mode: 'demo',
      skipped,
    }
  }
  return { course: { ...base, subtopics: withDays(template, draft.examDate) }, mode: 'demo', notesTooShort: notes.length > 0, skipped }
}

/**
 * Собрать курс. Есть Claude (внутри claude.ai или ключ API) — его собирает Claude:
 * план (секунды) → первые уроки параллельно → курс готов, остальные уроки дописываются в фоне.
 * Нет Claude — демо-режим. Если Claude есть, но не справился — CourseBuildError.
 */
export async function buildCourse(draft: CourseDraft, onStage?: (stage: BuildStage) => void): Promise<CourseBuildResult> {
  const engine = await activeEngine()
  if (!engine) return buildDemoCourse(draft)

  const template = buildSubtopics(draft.checkType, draft.examDate, draft.prepHours)
  const items = (draft.materials ?? []).filter((m) => m.status === 'ready')
  let notes = localTextOf(draft)
  let skipped = 0

  // Шаг 1: фото и сканы Claude переписывает в текст-конспект.
  const forAI = items.filter(needsAI)
  if (forAI.length) {
    onStage?.('materials')
    const digest = await digestMaterials(forAI, draft.title, engine)
    skipped = digest.failed
    if (digest.text) notes = tidy([notes, digest.text].filter(Boolean).join('\n\n')).slice(0, NOTES_PROMPT_MAX)
  }

  // Шаг 2: сам маршрут.
  onStage?.('course')
  const req = { ...draft, notes: notes || undefined, count: template.length }
  try {
    const plan = await generateOutline(engine, req)
    const first = await Promise.allSettled(plan.slice(0, FIRST_LESSONS).map((_, i) => generateSubtopic(engine, req, plan, i)))
    // Хватит одного готового урока: остальные (и неудавшийся) допишутся в фоне.
    const failed = first.find((r): r is PromiseRejectedResult => r.status === 'rejected')
    if (failed && first.every((r) => r.status === 'rejected')) throw failed.reason
    const subtopics = withDays(
      plan.map((p, i) => ({
        id: newId(),
        title: p.title,
        content: first[i]?.status === 'fulfilled' ? first[i].value : undefined,
      })),
      draft.examDate,
    )
    return {
      course: {
        ...baseOf(draft, newId()),
        fromNotes: notes ? true : undefined,
        generatedBy: 'claude',
        subtopics,
        aiPlan: subtopics.every((st) => st.content) ? undefined : { focus: plan.map((p) => p.focus), notes: req.notes },
      },
      mode: 'ai',
      skipped: skipped || undefined,
    }
  } catch (e) {
    throw new CourseBuildError(describeAiError(e))
  }
}

export const buildErrorText = (e: unknown) =>
  e instanceof CourseBuildError ? e.message : L('Что-то пошло не так', 'Щось пішло не так')
