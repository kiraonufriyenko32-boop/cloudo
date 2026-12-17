import type { CoursePicture } from '../courses'
import type { BoardStep } from './types'

/** Слова длиннее 4 букв без окончаний — грубая основа для сравнения текста слайда и картинки. */
function stems(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .split(/[^a-zа-яёієїґ0-9]+/i)
      .filter((w) => w.length > 4)
      .map((w) => w.slice(0, 6)),
  )
}

/**
 * Какая картинка стоит на каждом слайде доски (id или undefined).
 * Claude сам указывает номер картинки. В демо-режиме (без Claude) подбираем по совпадению
 * слов: картинка встаёт на слайд, если его текст и текст её слайда в презентации
 * делят хотя бы два слова. Одна картинка — на одном слайде.
 */
export function matchPictures(steps: BoardStep[], pictures: CoursePicture[], byWords: boolean): (string | undefined)[] {
  if (pictures.length === 0) return steps.map(() => undefined)
  const used = new Set<string>()
  if (!byWords) {
    return steps.map((st) => {
      const pic = st.picture !== undefined ? pictures[st.picture] : undefined
      if (!pic || used.has(pic.id)) return undefined
      used.add(pic.id)
      return pic.id
    })
  }
  const picStems = pictures.map((p) => stems(p.context))
  return steps.map((st) => {
    const words = stems(`${st.title} ${st.tutor}`)
    let best = -1
    let bestScore = 1
    picStems.forEach((ps, i) => {
      if (used.has(pictures[i].id)) return
      let score = 0
      ps.forEach((w) => words.has(w) && score++)
      if (score > bestScore) {
        best = i
        bestScore = score
      }
    })
    if (best === -1) return undefined
    used.add(pictures[best].id)
    return pictures[best].id
  })
}
