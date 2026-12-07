import { SVG_VIEWBOX } from './svg'
import { wrapWords } from './text'

/**
 * Багатоелементні SVG-схеми для демо-режиму (без нейромережі).
 * Та сама палітра й полотно 600×260, що й у схем від Claude: небесний, смарагдовий, бурштиновий.
 * Увесь текст екранується — схема збирається тільки з наших примітивів.
 */

const SKY = { stroke: '#38BDF8', fill: '#E0F2FE', deep: '#0284C7' }
const MINT = { stroke: '#10B981', fill: '#D1FAE5' }
const AMBER = { stroke: '#F59E0B', fill: '#FEF3C7' }
const INK = '#1E293B'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s)

/** Текст у кілька рядків, відцентрований по вертикалі навколо y. */
function textBlock(x: number, y: number, lines: string[], size: number, color = INK, weight = 600): string {
  const lh = size * 1.15
  const top = y - ((lines.length - 1) * lh) / 2
  const spans = lines.map((l, i) => `<tspan x="${x}" y="${(top + i * lh).toFixed(1)}">${esc(l)}</tspan>`).join('')
  return `<text text-anchor="middle" dominant-baseline="middle" font-size="${size}" font-weight="${weight}" fill="${color}">${spans}</text>`
}

/** Підібрати розмір шрифту, щоб текст влізав у рамку (Caveat ≈ 0,46 ширини символу від кегля). */
function fit(text: string, width: number, maxLines: number, sizes: number[]): { lines: string[]; size: number } | null {
  for (const size of sizes) {
    const lines = wrapWords(text, Math.max(6, Math.floor(width / (size * 0.46))))
    if (lines.length <= maxLines) return { lines, size }
  }
  return null
}

const ARROW_DEF =
  `<defs><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">` +
  `<path d="M0 0 L10 5 L0 10 z" fill="${SKY.deep}"/></marker></defs>`

const wrap = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${SVG_VIEWBOX}">${ARROW_DEF}${body}</svg>`

/** Визначення: термін → стрілка → пояснення + бурштинова плашка з ключовими словами. */
export function definitionScheme(term: string, meaning: string, keywords: string[], label = 'це'): string | null {
  const t = fit(cap(term), 150, 3, [26, 22, 19])
  const m = fit(cap(meaning), 300, 6, [21, 19, 17, 15])
  if (!t || !m) return null
  const kw = keywords.filter((k) => k.toLowerCase() !== term.toLowerCase()).slice(0, 3)
  const bottom = kw.length >= 1
  const h = bottom ? 172 : 220
  let body =
    `<rect x="18" y="20" width="176" height="${h}" rx="18" fill="${SKY.fill}" stroke="${SKY.stroke}" stroke-width="3"/>` +
    textBlock(106, 20 + h / 2, t.lines, t.size, SKY.deep, 700) +
    `<line x1="200" y1="${20 + h / 2}" x2="248" y2="${20 + h / 2}" stroke="${SKY.deep}" stroke-width="3" marker-end="url(#ah)"/>` +
    (label ? `<text x="224" y="${8 + h / 2}" text-anchor="middle" font-size="16" fill="${SKY.deep}">${esc(label)}</text>` : '') +
    `<rect x="256" y="20" width="326" height="${h}" rx="18" fill="${MINT.fill}" stroke="${MINT.stroke}" stroke-width="3"/>` +
    textBlock(419, 20 + h / 2, m.lines, m.size, INK, 500)
  if (bottom) {
    const w = 564 / kw.length
    kw.forEach((k, i) => {
      const x = 18 + i * w
      body +=
        `<rect x="${(x + 4).toFixed(1)}" y="204" width="${(w - 8).toFixed(1)}" height="40" rx="12" fill="${AMBER.fill}" stroke="${AMBER.stroke}" stroke-width="2.5"/>` +
        `<circle cx="${(x + 22).toFixed(1)}" cy="224" r="6" fill="${AMBER.stroke}"/>` +
        textBlock(x + w / 2 + 8, 225, [cap(k)], 20, INK, 600)
    })
  }
  return wrap(body)
}

/** Карта думок: у центрі тема слайда, навколо — 2–4 ключові поняття з цього слайда. */
export function mindMapScheme(center: string, terms: string[]): string | null {
  const c = fit(center, 190, 2, [24, 21, 18])
  const list = terms.slice(0, 4)
  if (!c || list.length < 2) return null
  const spots: [number, number][] =
    list.length === 2
      ? [
          [100, 130],
          [500, 130],
        ]
      : list.length === 3
        ? [
            [100, 60],
            [500, 60],
            [300, 226],
          ]
        : [
            [100, 52],
            [500, 52],
            [100, 208],
            [500, 208],
          ]
  const colors = [SKY, MINT, AMBER, MINT]
  let lines = ''
  let nodes = ''
  list.forEach((term, i) => {
    const [x, y] = spots[i]
    const col = colors[i]
    const f = fit(cap(term), 150, 2, [21, 18, 16]) ?? { lines: [cap(term)], size: 15 }
    lines += `<path d="M300 130 Q ${(300 + x) / 2} ${y === 130 ? 100 : 130} ${x} ${y}" fill="none" stroke="${col.stroke}" stroke-width="3" stroke-linecap="round"/>`
    nodes +=
      `<rect x="${x - 88}" y="${y - 24}" width="176" height="48" rx="16" fill="${col.fill}" stroke="${col.stroke}" stroke-width="2.5"/>` +
      textBlock(x, y + 1, f.lines, f.size, INK, 600)
  })
  const body =
    lines +
    `<ellipse cx="300" cy="130" rx="118" ry="50" fill="${SKY.fill}" stroke="${SKY.stroke}" stroke-width="3"/>` +
    textBlock(300, 131, c.lines, c.size, SKY.deep, 700) +
    nodes
  return wrap(body)
}

export interface SchemeItem {
  term: string
  /** Що саме сказано про поняття в матеріалі (решта речення) — показуємо, якщо вміщується повністю */
  note?: string
}

/** Ланцюжок: поняття по порядку, як вони йдуть у матеріалі, зі стрілками між ними. */
export function chainScheme(title: string, items: SchemeItem[]): string | null {
  const list = items.slice(0, 4)
  const head = fit(title, 540, 1, [24, 21, 18])
  if (!head || list.length < 2) return null
  const gap = 34
  const w = (564 - gap * (list.length - 1)) / list.length
  const colors = [SKY, MINT, AMBER, SKY]
  let body =
    `<rect x="18" y="14" width="564" height="46" rx="14" fill="${AMBER.fill}" stroke="${AMBER.stroke}" stroke-width="2.5"/>` +
    textBlock(300, 38, head.lines, head.size, INK, 700)
  list.forEach(({ term, note }, i) => {
    const x = 18 + i * (w + gap)
    const col = colors[i]
    const n = note ? fit(note, w - 18, 4, [17, 15, 14]) : null
    const f = fit(cap(term), w - 20, n ? 2 : 3, [22, 19, 16]) ?? { lines: [cap(term)], size: 14 }
    const y0 = 78
    const h = 168
    body +=
      `<rect x="${x.toFixed(1)}" y="${y0}" width="${w.toFixed(1)}" height="${h}" rx="18" fill="${col.fill}" stroke="${col.stroke}" stroke-width="3"/>` +
      `<circle cx="${(x + 20).toFixed(1)}" cy="${y0 + 20}" r="12" fill="${col.stroke}"/>` +
      `<text x="${(x + 20).toFixed(1)}" y="${y0 + 21}" text-anchor="middle" dominant-baseline="middle" font-size="16" font-weight="700" fill="#FFFFFF">${i + 1}</text>`
    if (n) {
      body +=
        textBlock(x + w / 2, y0 + 56, f.lines, f.size, INK, 700) +
        `<line x1="${(x + 16).toFixed(1)}" y1="${y0 + 56 + f.lines.length * f.size * 0.6 + 6}" x2="${(x + w - 16).toFixed(1)}" y2="${y0 + 56 + f.lines.length * f.size * 0.6 + 6}" stroke="${col.stroke}" stroke-width="2" stroke-dasharray="4 4"/>` +
        textBlock(x + w / 2, y0 + 122, n.lines, n.size, '#334155', 500)
    } else {
      body += textBlock(x + w / 2, y0 + h / 2 + 8, f.lines, f.size, INK, 700)
    }
    if (i < list.length - 1) {
      const y = y0 + h / 2
      body += `<line x1="${(x + w + 3).toFixed(1)}" y1="${y}" x2="${(x + w + gap - 5).toFixed(1)}" y2="${y}" stroke="${SKY.deep}" stroke-width="3" marker-end="url(#ah)"/>`
    }
  })
  return wrap(body)
}
