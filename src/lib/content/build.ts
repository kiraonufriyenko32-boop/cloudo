import type { BoardStep, ClozeTask, Flashcard, QuizQuestion, Shape, ShapeColor } from './types'

/** Короткие конструкторы примитивов — чтобы демо-контент читался как схема, а не как JSON. */
export const C = (x: number, y: number, r: number, color?: ShapeColor, fill?: boolean): Shape => ({
  kind: 'circle',
  x,
  y,
  r,
  color,
  fill,
})
export const E = (x: number, y: number, w: number, h: number, color?: ShapeColor, fill?: boolean): Shape => ({
  kind: 'ellipse',
  x,
  y,
  w,
  h,
  color,
  fill,
})
export const R = (x: number, y: number, w: number, h: number, color?: ShapeColor, fill?: boolean, r = 10): Shape => ({
  kind: 'rect',
  x,
  y,
  w,
  h,
  r,
  color,
  fill,
})
export const L = (x: number, y: number, x2: number, y2: number, color?: ShapeColor): Shape => ({
  kind: 'line',
  x,
  y,
  x2,
  y2,
  color,
})
export const A = (x: number, y: number, x2: number, y2: number, color?: ShapeColor): Shape => ({
  kind: 'arrow',
  x,
  y,
  x2,
  y2,
  color,
})
export const Q = (x: number, y: number, x2: number, y2: number, bend: number, color?: ShapeColor): Shape => ({
  kind: 'curve',
  x,
  y,
  x2,
  y2,
  r: bend,
  color,
})
/** Дуга без стрелки */
export const W = (x: number, y: number, x2: number, y2: number, bend: number, color?: ShapeColor): Shape => ({
  kind: 'arc',
  x,
  y,
  x2,
  y2,
  r: bend,
  color,
})
export const T = (x: number, y: number, text: string, color?: ShapeColor): Shape => ({ kind: 'text', x, y, text, color })
export const D = (x: number, y: number, color?: ShapeColor): Shape => ({ kind: 'dot', x, y, color })

export function step(
  title: string,
  tutor: string,
  gossip: string,
  tutorNotes: string[],
  gossipNotes: string[],
  shapes: Shape[],
): BoardStep {
  return { title, tutor, gossip, tutorNotes, gossipNotes, shapes }
}

/** Стабильные id карточек: «подтема#номер» — по ним работают «Разбор ошибок» и статистика. */
export const cards = (prefix: string, list: [string, string][]): Flashcard[] =>
  list.map(([q, a], i) => ({ id: `${prefix}#${i}`, q, a }))

/** Мини-тест: в источнике правильный вариант всегда первый — при показе варианты перемешиваются. */
export const quiz = (prefix: string, list: [string, string[], string, string][]): QuizQuestion[] =>
  list.map(([q, options, why, trap], i) => ({ id: `${prefix}#q${i}`, q, options, correct: 0, why, trap }))

/** «Собери мысль»: пропуски в [[двойных скобках]] + лишние плашки. */
export const cloze = (prefix: string, list: [string, string[]][]): ClozeTask[] =>
  list.map(([text, distractors], i) => ({ id: `${prefix}#c${i}`, text, distractors }))

/** Слова-пропуски из текста задания */
export const clozeAnswers = (text: string): string[] => [...text.matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => m[1].trim())
