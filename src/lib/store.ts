import { setCurrentLang, type Lang } from './i18n'
import type { MaterialKind, MaterialRef } from './materials/types'
import { useSyncExternalStore } from 'react'
import { sanitizeContent } from './content/validate'
import type { SubtopicContent, Tone } from './content/types'
import { CHECK_TYPES, GRADE_MAX, GRADE_MIN, type Course, type Subtopic } from './courses'
import { toKey } from './dates'
import { buildSubtopics } from './plan'

/**
 * Единое хранилище Cloudo. Один ключ в localStorage с номером версии формата.
 * Новые поля добавляются с безопасными значениями по умолчанию, старые данные не ломаются.
 */
type Raw = Record<string, unknown>

const STORAGE_KEY = 'cloudo:state'
const LEGACY_KEY_V1 = 'cloudo:v1'

export interface Settings {
  soundEnabled: boolean
  /** Тон объяснения по умолчанию */
  tone: Tone
  /** Озвучка доски (Web Speech API) */
  voiceEnabled: boolean
  /** Личный ключ Claude API (sk-ant-…) — хранится только в этом браузере */
  apiKey: string
  /** Язык интерфейса */
  lang: Lang
}

export interface Mistake {
  /** courseId:cardId */
  key: string
  courseId: string
  courseTitle: string
  subtopicTitle: string
  q: string
  a: string
  addedAt: number
}

export interface Stats {
  xp: number
  minutes: number
  /** Ключи выученных карточек (courseId:cardId) */
  learned: string[]
  /** Дни, когда был пройден хотя бы один урок (YYYY-MM-DD) */
  activeDays: string[]
  /** Счётчики сегодняшнего дня — для «Квестов дня» */
  today: DayStats
}

export interface DayStats {
  date: string
  xp: number
  lessons: number
  cards: number
}

export interface AppState {
  version: 2
  courses: Course[]
  activeCourseId: string | null
  settings: Settings
  mistakes: Mistake[]
  stats: Stats
}

/** Новым пользователям — украинский интерфейс. */
const DEFAULT_SETTINGS: Settings = { soundEnabled: true, tone: 'tutor', voiceEnabled: false, apiKey: '', lang: 'uk' }
const emptyDay = (date = ''): DayStats => ({ date, xp: 0, lessons: 0, cards: 0 })
const EMPTY_STATS: Stats = { xp: 0, minutes: 0, learned: [], activeDays: [], today: emptyDay() }

/** Счётчики дня: если наступил новый день — начинаем с нуля. */
function dayOf(stats: Stats): DayStats {
  const today = toKey(new Date())
  return stats.today.date === today ? stats.today : emptyDay(today)
}

const CHECK_IDS = new Set(CHECK_TYPES.map((c) => c.id))
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

// ---------- разбор и проверка сохранённых данных ----------

function parseSettings(v: unknown): Settings {
  if (!v || typeof v !== 'object') return DEFAULT_SETTINGS
  const s = v as Raw
  return {
    soundEnabled: typeof s.soundEnabled === 'boolean' ? s.soundEnabled : DEFAULT_SETTINGS.soundEnabled,
    tone: s.tone === 'gossip' || s.tone === 'tutor' ? s.tone : DEFAULT_SETTINGS.tone,
    voiceEnabled: typeof s.voiceEnabled === 'boolean' ? s.voiceEnabled : DEFAULT_SETTINGS.voiceEnabled,
    // Ключ Claude API (sk-ant-…). Старые ключи Gemini (AQ., AIza…) больше не нужны — сбрасываем.
    apiKey: typeof s.apiKey === 'string' && s.apiKey.trim().startsWith('sk-ant-') ? s.apiKey.trim().slice(0, 300) : '',
    // У сохранений до появления выбора языка интерфейс был русским — так и оставляем.
    lang: s.lang === 'uk' || s.lang === 'ru' ? s.lang : 'ru',
  }
}

function parseMistakes(v: unknown): Mistake[] {
  if (!Array.isArray(v)) return []
  const seen = new Set<string>()
  return v.filter((m): m is Mistake => {
    if (!m || typeof m !== 'object') return false
    const r = m as Raw
    const ok =
      typeof r.key === 'string' &&
      typeof r.courseId === 'string' &&
      typeof r.courseTitle === 'string' &&
      typeof r.subtopicTitle === 'string' &&
      typeof r.q === 'string' &&
      typeof r.a === 'string' &&
      typeof r.addedAt === 'number'
    if (!ok || seen.has(r.key as string)) return false
    seen.add(r.key as string)
    return true
  })
}

function parseStats(v: unknown): Stats {
  if (!v || typeof v !== 'object') return EMPTY_STATS
  const s = v as Raw
  const strings = (x: unknown) => (Array.isArray(x) ? [...new Set(x.filter((i): i is string => typeof i === 'string'))] : [])
  const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0)
  return {
    xp: n(s.xp),
    minutes: n(s.minutes),
    learned: strings(s.learned),
    activeDays: strings(s.activeDays)
      .filter((d) => DATE_RE.test(d))
      .sort()
      .slice(-400),
    today: parseDay(s.today, n),
  }
}

function parseAiPlan(v: unknown): Course['aiPlan'] {
  if (!v || typeof v !== 'object') return undefined
  const p = v as Raw
  if (!Array.isArray(p.focus)) return undefined
  return {
    focus: p.focus.map((f) => (typeof f === 'string' ? f.slice(0, 240) : '')),
    notes: typeof p.notes === 'string' ? p.notes.slice(0, 30_000) : undefined,
  }
}

function parseDay(v: unknown, n: (x: unknown) => number): DayStats {
  if (!v || typeof v !== 'object') return emptyDay()
  const d = v as Raw
  if (typeof d.date !== 'string' || !DATE_RE.test(d.date)) return emptyDay()
  return { date: d.date, xp: n(d.xp), lessons: n(d.lessons), cards: n(d.cards) }
}

function hasBaseFields(c: Raw): boolean {
  return (
    typeof c.id === 'string' &&
    typeof c.title === 'string' &&
    c.title.trim().length > 0 &&
    typeof c.targetGrade === 'number' &&
    c.targetGrade >= GRADE_MIN &&
    c.targetGrade <= GRADE_MAX &&
    typeof c.checkType === 'string' &&
    CHECK_IDS.has(c.checkType as Course['checkType']) &&
    typeof c.examDate === 'string' &&
    DATE_RE.test(c.examDate) &&
    (c.prepHours === null || [1, 2, 3, 4].includes(c.prepHours as number)) &&
    typeof c.createdAt === 'number'
  )
}

function parseSubtopic(v: unknown): Subtopic | null {
  if (!v || typeof v !== 'object') return null
  const s = v as Raw
  if (typeof s.id !== 'string' || typeof s.title !== 'string' || !s.title.trim()) return null
  const out: Subtopic = { id: s.id, title: s.title }
  if (s.content) {
    const content = sanitizeContent(s.content, `ai:${s.id}`)
    if (content) out.content = content
  }
  return out
}

const MATERIAL_KINDS = new Set<MaterialKind>(['document', 'presentation', 'pdf', 'image', 'video', 'audio', 'youtube', 'link'])

function parseMaterials(v: unknown): MaterialRef[] | undefined {
  if (!Array.isArray(v)) return undefined
  const out = v
    .filter(
      (m): m is MaterialRef =>
        !!m &&
        typeof m === 'object' &&
        MATERIAL_KINDS.has((m as MaterialRef).kind) &&
        typeof (m as MaterialRef).name === 'string',
    )
    .slice(0, 30)
    .map((m) => ({ kind: m.kind, name: m.name.slice(0, 200) }))
  return out.length ? out : undefined
}

function parseCourseV2(v: unknown): Course | null {
  if (!v || typeof v !== 'object') return null
  const c = v as Raw
  if (!hasBaseFields(c) || !Array.isArray(c.subtopics) || typeof c.progress !== 'number') return null
  const subtopics = c.subtopics.map(parseSubtopic).filter((s): s is Subtopic => s !== null)
  if (subtopics.length === 0) return null
  const course = c as unknown as Course
  const materials = parseMaterials(c.materials)
  // Курсы, собранные Gemini до появления поля generatedBy, узнаём по id карточек («ai…»).
  const generatedBy =
    c.generatedBy === 'claude'
      ? ('claude' as const)
      : c.generatedBy === 'gemini' || subtopics.some((st) => st.content?.cards.some((card) => card.id.startsWith('ai')))
        ? ('gemini' as const)
        : undefined
  return {
    ...course,
    materials,
    generatedBy,
    chestClaimed: c.chestClaimed === true || undefined,
    aiPlan: parseAiPlan(c.aiPlan),
    subtopics,
    progress: Math.max(0, Math.min(Math.floor(course.progress), subtopics.length)),
  }
}

function migrateCourseV1(v: unknown): Course | null {
  if (!v || typeof v !== 'object' || !hasBaseFields(v as Raw)) return null
  const c = v as Omit<Course, 'subtopics' | 'progress'>
  return { ...c, subtopics: buildSubtopics(c.checkType, c.examDate, c.prepHours), progress: 0 }
}

/** Чистый старт: ни курсов, ни монеток, ни статистики — только приглашение создать первый курс. */
function freshState(settings: Settings = DEFAULT_SETTINGS): AppState {
  return { version: 2, courses: [], activeCourseId: null, settings, mistakes: [], stats: EMPTY_STATS }
}

function readJSON(key: string): Raw | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as Raw) : null
  } catch {
    return null
  }
}

function read(): AppState {
  const current = readJSON(STORAGE_KEY)
  if (current?.version === 2 && Array.isArray(current.courses)) {
    const settings = parseSettings(current.settings)
    // Старые версии подкладывали демо-курсы с «пройденными» монетками — убираем их.
    const courses = current.courses.map(parseCourseV2).filter((c): c is Course => c !== null && !c.demo)
    if (courses.length === 0) return freshState(settings)
    const ids = new Set(courses.map((c) => c.id))
    const active = ids.has(current.activeCourseId as string) ? (current.activeCourseId as string) : courses[0].id
    return {
      version: 2,
      courses,
      activeCourseId: active,
      settings,
      mistakes: parseMistakes(current.mistakes).filter((m) => ids.has(m.courseId)),
      stats: parseStats(current.stats),
    }
  }

  const legacy = readJSON(LEGACY_KEY_V1)
  if (legacy?.version === 1 && Array.isArray(legacy.courses)) {
    const courses = legacy.courses.map(migrateCourseV1).filter((c): c is Course => c !== null)
    const migrated: AppState =
      courses.length === 0
        ? freshState()
        : {
            version: 2,
            courses,
            activeCourseId: courses.some((c) => c.id === legacy.activeCourseId)
              ? (legacy.activeCourseId as string)
              : courses[0].id,
            settings: { ...DEFAULT_SETTINGS, lang: 'ru' },
            mistakes: [],
            stats: EMPTY_STATS,
          }
    write(migrated)
    try {
      localStorage.removeItem(LEGACY_KEY_V1)
    } catch {
      /* хранилище недоступно — работаем в памяти */
    }
    return migrated
  }

  return freshState()
}

function write(next: AppState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Приватный режим / переполнение: приложение продолжает работать в памяти.
  }
}

// ---------- внешнее хранилище для React ----------

let state: AppState = read()
setCurrentLang(state.settings.lang)
const listeners = new Set<() => void>()

function setState(next: AppState) {
  state = next
  setCurrentLang(next.settings.lang)
  write(next)
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  const onStorage = (e: StorageEvent) => {
    if (e.key !== STORAGE_KEY) return
    state = read()
    setCurrentLang(state.settings.lang)
    listener()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

function setSettings(patch: Partial<Settings>) {
  const next = { ...state.settings, ...patch }
  if ((Object.keys(patch) as (keyof Settings)[]).every((k) => state.settings[k] === next[k])) return
  setState({ ...state, settings: next })
}

export const actions = {
  /** Claude дописал урок подтемы. Когда готовы все — план больше не нужен. */
  setSubtopicContent(courseId: string, subtopicId: string, content: SubtopicContent) {
    setState({
      ...state,
      courses: state.courses.map((c) => {
        if (c.id !== courseId) return c
        const subtopics = c.subtopics.map((st) => (st.id === subtopicId ? { ...st, content } : st))
        return { ...c, subtopics, aiPlan: subtopics.every((st) => st.content) ? undefined : c.aiPlan }
      }),
    })
  },

  /** Открыть «Сундук награды» на тропинке: один раз на курс, бонус к опыту. */
  claimChest(courseId: string, xp: number) {
    const course = state.courses.find((c) => c.id === courseId)
    if (!course || course.chestClaimed) return
    const day = dayOf(state.stats)
    setState({
      ...state,
      courses: state.courses.map((c) => (c.id === courseId ? { ...c, chestClaimed: true } : c)),
      stats: { ...state.stats, xp: state.stats.xp + xp, today: { ...day, xp: day.xp + xp } },
    })
  },

  /** Удалить набор вместе с его ошибками; активным становится следующий набор. */
  removeCourse(courseId: string) {
    const courses = state.courses.filter((c) => c.id !== courseId)
    if (courses.length === state.courses.length) return
    setState({
      ...state,
      courses,
      activeCourseId: state.activeCourseId === courseId ? (courses[0]?.id ?? null) : state.activeCourseId,
      mistakes: state.mistakes.filter((m) => m.courseId !== courseId),
    })
  },

  addCourse(course: Course) {
    setState({ ...state, courses: [course, ...state.courses], activeCourseId: course.id })
  },
  setActiveCourse(id: string) {
    if (state.activeCourseId === id || !state.courses.some((c) => c.id === id)) return
    setState({ ...state, activeCourseId: id })
  },

  setSoundEnabled: (soundEnabled: boolean) => setSettings({ soundEnabled }),
  setTone: (tone: Tone) => setSettings({ tone }),
  setVoiceEnabled: (voiceEnabled: boolean) => setSettings({ voiceEnabled }),
  setApiKey: (apiKey: string) => setSettings({ apiKey: apiKey.trim().slice(0, 300) }),
  setLang: (lang: Lang) => setSettings({ lang }),

  /** Засчитать подтему. Продвигает маршрут, только если это текущая монетка (повтор пройденной не сдвигает). */
  completeSubtopic(courseId: string, index: number) {
    setState({
      ...state,
      courses: state.courses.map((c) =>
        c.id === courseId && index === c.progress && c.progress < c.subtopics.length ? { ...c, progress: c.progress + 1 } : c,
      ),
    })
  },

  /** Итоги урока → статистика профиля. */
  recordLesson({ minutes, xp, learnedKeys }: { minutes: number; xp: number; learnedKeys: string[] }) {
    const today = toKey(new Date())
    const learned = new Set(state.stats.learned)
    learnedKeys.forEach((k) => learned.add(k))
    const days = state.stats.activeDays.includes(today) ? state.stats.activeDays : [...state.stats.activeDays, today].slice(-400)
    const day = dayOf(state.stats)
    setState({
      ...state,
      stats: {
        xp: state.stats.xp + xp,
        minutes: state.stats.minutes + minutes,
        learned: [...learned],
        activeDays: days,
        today: { ...day, xp: day.xp + xp, lessons: day.lessons + 1, cards: day.cards + learnedKeys.length },
      },
    })
  },

  /** «Повторить» → карточка попадает в «Разбор ошибок» (без дублей). */
  addMistake(m: Omit<Mistake, 'addedAt'>) {
    if (state.mistakes.some((x) => x.key === m.key)) return
    setState({ ...state, mistakes: [...state.mistakes, { ...m, addedAt: Date.now() }] })
  },

  /** «Знаю!» в тренировке ошибок → карточка уходит из списка и считается выученной. */
  resolveMistake(key: string) {
    if (!state.mistakes.some((m) => m.key === key)) return
    const learned = state.stats.learned.includes(key) ? state.stats.learned : [...state.stats.learned, key]
    setState({
      ...state,
      mistakes: state.mistakes.filter((m) => m.key !== key),
      stats: { ...state.stats, learned, today: { ...dayOf(state.stats), cards: dayOf(state.stats).cards + 1 } },
    })
  },

  /**
   * Начать с нуля: удаляются курсы, монетки, ошибки, статистика и настройки.
   * keepApiKey — оставить сохранённый ключ Gemini, чтобы не вставлять его заново.
   */
  resetAll(keepApiKey: boolean) {
    const apiKey = keepApiKey ? state.settings.apiKey : ''
    try {
      localStorage.removeItem(STORAGE_KEY)
      localStorage.removeItem(LEGACY_KEY_V1)
    } catch {
      /* хранилище недоступно — состояние всё равно обнулится в памяти */
    }
    setState(freshState({ ...DEFAULT_SETTINGS, apiKey, lang: state.settings.lang }))
  },
}

/**
 * Подписка на кусочек состояния: компонент перерисуется, только когда этот кусочек изменился.
 * Селектор должен возвращать уже существующую ссылку (без создания новых объектов).
 */
export function useAppState<T>(selector: (s: AppState) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => selector(state),
    () => selector(state),
  )
}

/** Чтение состояния вне React (звуковой движок, генерация курса). */
export const getAppState = () => state

export const selectCourses = (s: AppState) => s.courses
export const selectActiveCourseId = (s: AppState) => s.activeCourseId
export const selectActiveCourse = (s: AppState) => s.courses.find((c) => c.id === s.activeCourseId) ?? null
export const selectSettings = (s: AppState) => s.settings
/** Счётчики сегодняшнего дня (вчерашние обнуляются при чтении) */
let freshDay: DayStats = emptyDay()
export const selectToday = (s: AppState): DayStats => {
  const today = toKey(new Date())
  if (s.stats.today.date === today) return s.stats.today
  // Один и тот же объект для «пустого сегодня» — иначе useSyncExternalStore зациклится.
  if (freshDay.date !== today) freshDay = emptyDay(today)
  return freshDay
}
export const selectSoundEnabled = (s: AppState) => s.settings.soundEnabled
export const selectMistakes = (s: AppState) => s.mistakes
export const selectMistakeCount = (s: AppState) => s.mistakes.length
export const selectStats = (s: AppState) => s.stats
