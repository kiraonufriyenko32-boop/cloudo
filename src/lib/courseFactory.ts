import { courseFromNotes, notesUsable } from './content/fromNotes'
import { newId, type CheckType, type Course, type PrepHours } from './courses'
import type { DateKey } from './dates'
import { describeGeminiError, generateCourse, GeminiError } from './gemini'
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
}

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
}

/**
 * Собрать курс. С ключом — Gemini (по конспекту, если он есть). Без ключа или при ошибке —
 * демо-генератор: из конспекта, а если его нет или он слишком короткий — умный шаблон.
 * Никогда не бросает исключений: курс создаётся всегда.
 */
export async function buildCourse(draft: CourseDraft): Promise<CourseBuildResult> {
  const template = buildSubtopics(draft.checkType, draft.examDate, draft.prepHours)
  const notes = draft.notes?.trim() ?? ''
  const hasNotes = notes.length > 0
  const id = newId()
  const base: Omit<Course, 'subtopics'> = {
    id,
    title: draft.title,
    targetGrade: draft.targetGrade,
    checkType: draft.checkType,
    examDate: draft.examDate,
    prepHours: draft.prepHours,
    progress: 0,
    createdAt: Date.now(),
  }

  /** Курс без ИИ: из конспекта, если получилось, иначе по шаблону. */
  const offline = (extra: Partial<CourseBuildResult>): CourseBuildResult => {
    const fromNotes = hasNotes && notesUsable(notes) ? courseFromNotes(notes, template.length, id) : null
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
  if (!apiKey) return offline({ reason: describeGeminiError(new GeminiError('no-key')), noKey: true })

  try {
    const generated = await generateCourse({ ...draft, notes: hasNotes ? notes : undefined, count: template.length }, apiKey)
    return {
      course: {
        ...base,
        fromNotes: hasNotes || undefined,
        subtopics: generated.map((g) => ({ id: newId(), title: g.title, content: g.content })),
      },
      mode: 'ai',
    }
  } catch (e) {
    return offline({ reason: describeGeminiError(e) })
  }
}
