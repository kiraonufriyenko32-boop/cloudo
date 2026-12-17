import { setCurrentLang, type Lang } from './i18n'
import type { MaterialKind, MaterialRef } from './materials/types'
import { useSyncExternalStore } from 'react'
import { sanitizeContent } from './content/validate'
import type { SubtopicContent, Tone } from './content/types'
import { CHECK_TYPES, GRADE_MAX, GRADE_MIN, newId, type Course, type Subtopic } from './courses'
import { addDays, startOfToday, toKey } from './dates'
import { deletePictures } from './pictureStore'
import { firstReview, nextReview } from './review'
import {
  CHEST_GEMS,
  FREEZE_COST,
  MAX_FREEZES,
  MAX_HEARTS,
  REFILL_COST,
  START_GEMS,
  applyFreezes,
  loseHeart,
  rankOf,
  regenHearts,
  settleTier,
  standings,
  weekKey,
} from './game'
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
  /** Кристаллы — валюта магазина */
  gems: number
  /** Жизни и момент, от которого отсчитывается восстановление следующей */
  hearts: number
  heartsAt: number
  /** Купленные заморозки серии и дни, которые они закрыли */
  freezes: number
  frozenDays: string[]
  /** Очки текущей недели (ключ — понедельник) и номер лиги */
  week: { key: string; xp: number }
  league: number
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
  /** Карточки на умном повторении */
  reviews: ReviewCard[]
  /** Свои заметки-конспекты */
  notes: Note[]
  stats: Stats
}

export interface ReviewCard {
  key: string
  courseId: string
  courseTitle: string
  q: string
  a: string
  /** Сколько повторений подряд пройдено (см. lib/review) */
  stage: number
  /** День следующего показа (YYYY-MM-DD) */
  due: string
}

export interface Note {
  id: string
  title: string
  body: string
  updatedAt: number
}

/** Новым пользователям — украинский интерфейс. */
const DEFAULT_SETTINGS: Settings = { soundEnabled: true, tone: 'tutor', voiceEnabled: false, apiKey: '', lang: 'uk' }
const emptyDay = (date = ''): DayStats => ({ date, xp: 0, lessons: 0, cards: 0 })
const EMPTY_STATS: Stats = {
  xp: 0,
  minutes: 0,
  learned: [],
  activeDays: [],
  today: emptyDay(),
  gems: START_GEMS,
  hearts: MAX_HEARTS,
  heartsAt: 0,
  freezes: 0,
  frozenDays: [],
  week: { key: '', xp: 0 },
  league: 0,
}

/** Новая неделя: подводим итог лиги по таблице прошлой недели и обнуляем недельные очки. */
function rollWeek(stats: Stats): Stats {
  const key = weekKey(new Date())
  if (stats.week.key === key) return stats
  const league = stats.week.key
    ? settleTier(stats.league, rankOf(standings(stats.week.key, stats.league, stats.week.xp, 1, '')), stats.week.xp)
    : stats.league
  return { ...stats, league, week: { key, xp: 0 } }
}

/** Пропущенные дни закрываются купленными заморозками серии. */
function keepStreak(stats: Stats): Stats {
  const r = applyFreezes(stats.activeDays, stats.frozenDays, stats.freezes, startOfToday())
  return r.freezes === stats.freezes ? stats : { ...stats, ...r }
}

const refresh = (stats: Stats): Stats => keepStreak(rollWeek(stats))

/** Начислить опыт (в общий счёт, в сегодняшний день и в лигу) и кристаллы. */
function earn(stats: Stats, xp: number, gems = 0): Stats {
  const s = rollWeek(stats)
  const day = dayOf(s)
  return {
    ...s,
    xp: s.xp + xp,
    gems: s.gems + gems,
    today: { ...day, xp: day.xp + xp },
    week: { ...s.week, xp: s.week.xp + xp },
  }
}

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
    // Ключ Claude API (sk-ant-…). Старые ключи Claude (AQ., AIza…) больше не нужны — сбрасываем.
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

function parseReviews(v: unknown): ReviewCard[] {
  if (!Array.isArray(v)) return []
  const seen = new Set<string>()
  return v.filter((x): x is ReviewCard => {
    if (!x || typeof x !== 'object') return false
    const r = x as Raw
    const ok =
      typeof r.key === 'string' &&
      typeof r.courseId === 'string' &&
      typeof r.courseTitle === 'string' &&
      typeof r.q === 'string' &&
      typeof r.a === 'string' &&
      typeof r.stage === 'number' &&
      typeof r.due === 'string' &&
      DATE_RE.test(r.due)
    if (!ok || seen.has(r.key as string)) return false
    seen.add(r.key as string)
    return true
  })
}

function parseNotes(v: unknown): Note[] {
  if (!Array.isArray(v)) return []
  return v.filter((x): x is Note => {
    if (!x || typeof x !== 'object') return false
    const r = x as Raw
    return typeof r.id === 'string' && typeof r.title === 'string' && typeof r.body === 'string' && typeof r.updatedAt === 'number'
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
    // Поля игры появились позже: у старых сохранений — стартовые значения.
    gems: typeof s.gems === 'number' ? n(s.gems) : START_GEMS,
    hearts: typeof s.hearts === 'number' ? Math.min(MAX_HEARTS, n(s.hearts)) : MAX_HEARTS,
    heartsAt: n(s.heartsAt),
    freezes: Math.min(MAX_FREEZES, n(s.freezes)),
    frozenDays: strings(s.frozenDays)
      .filter((d) => DATE_RE.test(d))
      .slice(-400),
    week: parseWeek(s.week, n),
    league: Math.min(9, n(s.league)),
  }
}

function parseWeek(v: unknown, n: (x: unknown) => number): Stats['week'] {
  if (!v || typeof v !== 'object') return { key: '', xp: 0 }
  const w = v as Raw
  return typeof w.key === 'string' && DATE_RE.test(w.key) ? { key: w.key, xp: n(w.xp) } : { key: '', xp: 0 }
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
  if (typeof s.day === 'string' && DATE_RE.test(s.day)) out.day = s.day
  if (s.done === true) out.done = true
  if (s.content) {
    const content = sanitizeContent(s.content, `ai:${s.id}`)
    if (content) out.content = content
  }
  return out
}

const MATERIAL_KINDS = new Set<MaterialKind>(['document', 'presentation', 'pdf', 'image', 'video', 'audio', 'youtube', 'link'])

function parsePictures(v: unknown): Course['pictures'] {
  if (!Array.isArray(v)) return undefined
  const list = v
    .filter((p): p is { id: string; context: string } => !!p && typeof p.id === 'string' && typeof p.context === 'string')
    .slice(0, 24)
    .map((p) => ({ id: p.id, context: p.context.slice(0, 400) }))
  return list.length ? list : undefined
}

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
  const parsed = c.subtopics.map(parseSubtopic).filter((s): s is Subtopic => s !== null)
  if (parsed.length === 0) return null
  // Старые курсы хранили только счётчик: первые progress занятий считаем пройденными.
  const legacy = Math.max(0, Math.floor(c.progress))
  const subtopics = parsed.some((s) => s.done) ? parsed : parsed.map((s, i) => (i < legacy ? { ...s, done: true as const } : s))
  const course = c as unknown as Course
  const materials = parseMaterials(c.materials)
  // Курсы, собранные Claude до появления поля generatedBy, узнаём по id карточек («ai…»).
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
    pictures: parsePictures(c.pictures),
    subtopics,
    progress: subtopics.filter((s) => s.done).length,
  }
}

function migrateCourseV1(v: unknown): Course | null {
  if (!v || typeof v !== 'object' || !hasBaseFields(v as Raw)) return null
  const c = v as Omit<Course, 'subtopics' | 'progress'>
  return { ...c, subtopics: buildSubtopics(c.checkType, c.examDate, c.prepHours), progress: 0 }
}

/** Чистый старт: ни курсов, ни монеток, ни статистики — только приглашение создать первый курс. */
function freshState(settings: Settings = DEFAULT_SETTINGS): AppState {
  return { version: 2, courses: [], activeCourseId: null, settings, mistakes: [], reviews: [], notes: [], stats: EMPTY_STATS }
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
    if (courses.length === 0) return { ...freshState(settings), notes: parseNotes(current.notes) }
    const ids = new Set(courses.map((c) => c.id))
    const active = ids.has(current.activeCourseId as string) ? (current.activeCourseId as string) : courses[0].id
    return {
      version: 2,
      courses,
      activeCourseId: active,
      settings,
      mistakes: parseMistakes(current.mistakes).filter((m) => ids.has(m.courseId)),
      reviews: parseReviews(current.reviews).filter((r) => ids.has(r.courseId)),
      notes: parseNotes(current.notes),
      stats: refresh(parseStats(current.stats)),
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
            reviews: [],
            notes: [],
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
    setState({
      ...state,
      courses: state.courses.map((c) => (c.id === courseId ? { ...c, chestClaimed: true } : c)),
      stats: earn(state.stats, xp, CHEST_GEMS),
    })
  },

  /** Удалить набор вместе с его ошибками; активным становится следующий набор. */
  removeCourse(courseId: string) {
    const courses = state.courses.filter((c) => c.id !== courseId)
    if (courses.length === state.courses.length) return
    const gone = state.courses.find((c) => c.id === courseId)
    void deletePictures(gone?.pictures?.map((p) => p.id) ?? [])
    setState({
      ...state,
      courses,
      activeCourseId: state.activeCourseId === courseId ? (courses[0]?.id ?? null) : state.activeCourseId,
      mistakes: state.mistakes.filter((m) => m.courseId !== courseId),
      reviews: state.reviews.filter((r) => r.courseId !== courseId),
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

  /** Засчитать занятие. Можно пройти раньше своего дня и не по порядку; повтор пройденного ничего не меняет. */
  completeSubtopic(courseId: string, index: number) {
    setState({
      ...state,
      courses: state.courses.map((c) => {
        if (c.id !== courseId || !c.subtopics[index] || c.subtopics[index].done) return c
        const subtopics = c.subtopics.map((s, i) => (i === index ? { ...s, done: true as const } : s))
        return { ...c, subtopics, progress: subtopics.filter((s) => s.done).length }
      }),
    })
  },

  /** Итоги урока → статистика профиля, очки лиги и кристаллы. */
  recordLesson({ minutes, xp, gems = 0, learnedKeys }: { minutes: number; xp: number; gems?: number; learnedKeys: string[] }) {
    const today = toKey(new Date())
    const base = earn(refresh(state.stats), xp, gems)
    const learned = new Set(base.learned)
    learnedKeys.forEach((k) => learned.add(k))
    setState({
      ...state,
      stats: {
        ...base,
        minutes: base.minutes + minutes,
        learned: [...learned],
        activeDays: base.activeDays.includes(today) ? base.activeDays : [...base.activeDays, today].slice(-400),
        today: { ...base.today, lessons: base.today.lessons + 1, cards: base.today.cards + learnedKeys.length },
      },
    })
  },

  /** Ошибка в уроке: минус одна жизнь. */
  loseHeart() {
    setState({ ...state, stats: { ...state.stats, ...loseHeart(state.stats, Date.now()) } })
  },

  /** Магазин: восстановить все жизни за кристаллы. Возвращает false, если кристаллов не хватает. */
  refillHearts(): boolean {
    const { hearts } = regenHearts(state.stats, Date.now())
    if (hearts >= MAX_HEARTS || state.stats.gems < REFILL_COST) return false
    setState({ ...state, stats: { ...state.stats, gems: state.stats.gems - REFILL_COST, hearts: MAX_HEARTS, heartsAt: Date.now() } })
    return true
  },

  /** Магазин: купить заморозку серии (не больше двух в запасе). */
  buyFreeze(): boolean {
    if (state.stats.freezes >= MAX_FREEZES || state.stats.gems < FREEZE_COST) return false
    setState({ ...state, stats: { ...state.stats, gems: state.stats.gems - FREEZE_COST, freezes: state.stats.freezes + 1 } })
    return true
  },

  /** Карточки занятия уходят на умное повторение: первое — завтра (уже стоящие в очереди не трогаем). */
  scheduleReviews(cards: Omit<ReviewCard, 'stage' | 'due'>[]) {
    const have = new Set(state.reviews.map((r) => r.key))
    const fresh = cards.filter((c) => !have.has(c.key))
    if (fresh.length === 0) return
    const first = firstReview()
    const due = toKey(addDays(startOfToday(), first.inDays))
    setState({ ...state, reviews: [...state.reviews, ...fresh.map((c) => ({ ...c, stage: first.stage, due }))] })
  },

  /** Ответ на повторении: «знаю» — интервал растёт (1 → 3 → 7 дней), «не помню» — снова завтра. */
  answerReview(key: string, known: boolean) {
    const card = state.reviews.find((r) => r.key === key)
    if (!card) return
    const next = nextReview(card.stage, known)
    setState({
      ...state,
      reviews: next
        ? state.reviews.map((r) =>
            r.key === key ? { ...r, stage: next.stage, due: toKey(addDays(startOfToday(), next.inDays)) } : r,
          )
        : state.reviews.filter((r) => r.key !== key),
    })
  },

  addNote(title: string, body = ''): string {
    const id = newId()
    setState({ ...state, notes: [{ id, title, body, updatedAt: Date.now() }, ...state.notes] })
    return id
  },

  updateNote(id: string, patch: { title?: string; body?: string }) {
    setState({
      ...state,
      notes: state.notes.map((n) =>
        n.id === id
          ? {
              ...n,
              ...(patch.title !== undefined ? { title: patch.title.slice(0, 120) } : {}),
              ...(patch.body !== undefined ? { body: patch.body.slice(0, 40_000) } : {}),
              updatedAt: Date.now(),
            }
          : n,
      ),
    })
  },

  removeNote(id: string) {
    setState({ ...state, notes: state.notes.filter((n) => n.id !== id) })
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
    // Практика ошибок возвращает жизнь — как тренировка в Duolingo.
    const h = regenHearts(state.stats, Date.now())
    setState({
      ...state,
      mistakes: state.mistakes.filter((m) => m.key !== key),
      stats: {
        ...state.stats,
        learned,
        hearts: Math.min(MAX_HEARTS, h.hearts + 1),
        heartsAt: h.heartsAt,
        today: { ...dayOf(state.stats), cards: dayOf(state.stats).cards + 1 },
      },
    })
  },

  /**
   * Начать с нуля: удаляются курсы, монетки, ошибки, статистика и настройки.
   * keepApiKey — оставить сохранённый ключ Claude, чтобы не вставлять его заново.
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
export const selectReviews = (s: AppState) => s.reviews
export const selectNotes = (s: AppState) => s.notes
export const selectMistakeCount = (s: AppState) => s.mistakes.length
export const selectStats = (s: AppState) => s.stats
export const selectGems = (s: AppState) => s.stats.gems
/** Жизни с учётом восстановления по времени */
export const selectHearts = (s: AppState) => regenHearts(s.stats, Date.now()).hearts
