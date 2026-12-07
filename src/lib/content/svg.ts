/**
 * Безопасная SVG-схема от модели. Ответ модели — недоверенный текст, поэтому SVG проходит
 * строгий белый список: только фигуры, текст и градиенты; без скриптов, обработчиков,
 * внешних ссылок, стилей и <foreignObject>. Всё, что не в списке, удаляется.
 */

export const SVG_VIEWBOX = '0 0 600 260'
const MAX_SVG_CHARS = 40_000

const ELEMENTS = new Set([
  'svg',
  'g',
  'defs',
  'title',
  'desc',
  'rect',
  'circle',
  'ellipse',
  'line',
  'polyline',
  'polygon',
  'path',
  'text',
  'tspan',
  'lineargradient',
  'radialgradient',
  'stop',
  'marker',
  'clippath',
])

const ATTRIBUTES = new Set([
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'fx',
  'fy',
  'width',
  'height',
  'd',
  'points',
  'transform',
  'fill',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-dasharray',
  'stroke-dashoffset',
  'opacity',
  'fill-opacity',
  'stroke-opacity',
  'fill-rule',
  'font-size',
  'font-weight',
  'font-style',
  'font-family',
  'text-anchor',
  'dominant-baseline',
  'letter-spacing',
  'dx',
  'dy',
  'id',
  'offset',
  'stop-color',
  'stop-opacity',
  'gradientunits',
  'gradienttransform',
  'markerwidth',
  'markerheight',
  'refx',
  'refy',
  'orient',
  'markerunits',
  'marker-end',
  'marker-start',
  'marker-mid',
  'clip-path',
  'viewbox',
  'preserveaspectratio',
])

/** Значения атрибутов: никаких javascript:, data:, внешних url(...) — только ссылки на свои id. */
function safeValue(name: string, value: string): boolean {
  const v = value.trim().toLowerCase()
  if (v.includes('javascript:') || v.includes('data:') || v.includes('expression(') || v.includes('<')) return false
  if (v.includes('url(')) return /^url\(#[\w-]+\)$/.test(v)
  if (name === 'font-family') return /^[\w\s,'"-]+$/.test(value)
  return value.length <= 2000
}

function clean(el: Element, doc: Document): Element | null {
  const tag = el.localName.toLowerCase()
  if (!ELEMENTS.has(tag)) return null
  const out = doc.createElementNS('http://www.w3.org/2000/svg', el.localName)
  for (const attr of Array.from(el.attributes)) {
    const name = attr.localName.toLowerCase()
    if (ATTRIBUTES.has(name) && safeValue(name, attr.value)) out.setAttribute(attr.localName, attr.value)
  }
  for (const child of Array.from(el.childNodes)) {
    if (child.nodeType === 3) out.appendChild(doc.createTextNode(child.textContent ?? ''))
    else if (child.nodeType === 1) {
      const c = clean(child as Element, doc)
      if (c) out.appendChild(c)
    }
  }
  return out
}

/** Очищенная разметка SVG или undefined, если это не схема (пустая, сломанная, без фигур). */
export function sanitizeSvg(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || typeof DOMParser === 'undefined') return undefined
  const source = raw.trim().replace(/^```(?:svg|xml)?\s*|\s*```$/g, '')
  if (!source.startsWith('<svg') || source.length > MAX_SVG_CHARS) return undefined
  const parsed = new DOMParser().parseFromString(source, 'image/svg+xml')
  const root = parsed.documentElement
  if (!root || root.localName !== 'svg' || parsed.getElementsByTagName('parsererror').length) return undefined

  const doc = document.implementation.createDocument('http://www.w3.org/2000/svg', 'svg', null)
  const safe = clean(root, doc)
  if (!safe) return undefined
  // Размер задаёт доска: фиксированная система координат, ширина по контейнеру.
  safe.setAttribute('viewBox', SVG_VIEWBOX)
  safe.removeAttribute('width')
  safe.removeAttribute('height')
  safe.setAttribute('xmlns', 'http://www.w3.org/2000/svg')

  // Схема должна быть схемой: хотя бы 4 фигуры и хотя бы одна подпись.
  const shapes = safe.querySelectorAll('rect,circle,ellipse,line,polyline,polygon,path').length
  const labels = Array.from(safe.querySelectorAll('text')).filter((t) => (t.textContent ?? '').trim()).length
  if (shapes < 4 || labels < 1) return undefined
  return new XMLSerializer().serializeToString(safe)
}
