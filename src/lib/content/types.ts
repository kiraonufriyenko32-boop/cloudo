import { L } from '../i18n'

/** Тон объяснения на доске */
export type Tone = 'tutor' | 'gossip'

export const TONES: { id: Tone; readonly label: string; readonly short: string }[] = [
  {
    id: 'tutor',
    get label() {
      return L('Дружелюбный репетитор', 'Доброзичливий репетитор')
    },
    get short() {
      return L('Репетитор', 'Репетитор')
    },
  },
  {
    id: 'gossip',
    get label() {
      return L('На мемах и сплетнях', 'На мемах і плітках')
    },
    get short() {
      return L('Сплетни', 'Плітки')
    },
  },
]

export type ShapeKind = 'circle' | 'ellipse' | 'rect' | 'line' | 'arrow' | 'curve' | 'arc' | 'text' | 'dot'
export type ShapeColor = 'sky' | 'deep' | 'ink' | 'muted' | 'coral' | 'mint' | 'amber'

/**
 * Единый «плоский» формат SVG-примитива — одинаковый для демо-контента и ответа Claude.
 * Холст доски: viewBox 0 0 400 260.
 *  circle  — центр (x, y), радиус r
 *  ellipse — центр (x, y), полуоси w (по X) и h (по Y)
 *  rect    — левый верхний угол (x, y), размер w × h, скругление r
 *  line / arrow — от (x, y) до (x2, y2)
 *  curve   — дуговая стрелка от (x, y) до (x2, y2), r — изгиб (может быть отрицательным)
 *  arc     — такая же дуга, но без наконечника (спирали, складки, маршруты)
 *  text    — рукописная подпись в точке (x, y), центрируется по x
 *  dot     — точка (x, y)
 */
export interface Shape {
  kind: ShapeKind
  x: number
  y: number
  x2?: number
  y2?: number
  w?: number
  h?: number
  r?: number
  text?: string
  color?: ShapeColor
  /** Мягкая полупрозрачная заливка фигуры */
  fill?: boolean
}

export interface BoardStep {
  title: string
  tutor: string
  gossip: string
  /** Рукописные заметки на полях */
  tutorNotes: string[]
  gossipNotes: string[]
  shapes: Shape[]
  /** Готовая SVG-схема от ИИ (viewBox 0 0 600 260, уже очищена) — рисуется вместо shapes */
  svg?: string
  /** Рукописный лайфхак для запоминания (отдельно от объяснения) */
  tip?: string
  /** Картинка из презентации ученика: индекс в course.pictures */
  picture?: number
}

export interface Flashcard {
  id: string
  q: string
  a: string
}

/** Вопрос мини-теста: 4 варианта, правильный — по индексу correct */
export interface QuizQuestion {
  id: string
  q: string
  options: string[]
  correct: number
  /** Почему правильный ответ верен */
  why: string
  /** В чём ловушка — показывается при ошибке */
  trap: string
}

/**
 * Задание «Собери мысль»: текст с пропусками в двойных скобках —
 * «Клетку открыл [[Гук]] в [[1665]] году». distractors — лишние плашки.
 */
export interface ClozeTask {
  id: string
  text: string
  distractors: string[]
}

export interface SubtopicContent {
  steps: BoardStep[]
  cards: Flashcard[]
  quiz?: QuizQuestion[]
  practice?: ClozeTask[]
}

/** Контент, у которого гарантированно есть все 4 этапа урока */
export type FullContent = Required<SubtopicContent>

export const BOARD_W = 400
export const BOARD_H = 260
