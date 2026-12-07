import { L } from '../../lib/i18n'
import { motion } from 'framer-motion'
import { Eraser, Highlighter, PenLine, Trash2 } from 'lucide-react'
import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { BOARD_H, BOARD_W } from '../../lib/content/types'
import { spring } from '../../lib/motion'

export type MarkerTool = 'pen' | 'highlight' | 'eraser'

export interface Stroke {
  tool: 'pen' | 'highlight'
  points: [number, number][]
}

const STYLE: Record<Stroke['tool'], { color: string; width: number; opacity: number }> = {
  pen: { color: '#38BDF8', width: 3.5, opacity: 1 },
  highlight: { color: '#FACC15', width: 15, opacity: 0.42 },
}

/** Сглаженный путь по точкам: квадратичные кривые через середины отрезков. */
function toPath(points: [number, number][]): string {
  if (points.length === 0) return ''
  if (points.length === 1) {
    const [x, y] = points[0]
    return `M ${x} ${y} L ${x + 0.1} ${y + 0.1}`
  }
  let d = `M ${points[0][0]} ${points[0][1]}`
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i]
    const [nx, ny] = points[i + 1]
    d += ` Q ${x} ${y} ${(x + nx) / 2} ${(y + ny) / 2}`
  }
  const [lx, ly] = points[points.length - 1]
  return `${d} L ${lx} ${ly}`
}

interface MarkerLayerProps {
  tool: MarkerTool | null
  strokes: Stroke[]
  onChange: (strokes: Stroke[]) => void
}

/**
 * Слой для пометок поверх схемы доски — в тех же координатах (viewBox 400×260),
 * поэтому рисунок не «уезжает» при изменении размера экрана. Палец, стилус и мышь — через Pointer Events.
 */
export function MarkerLayer({ tool, strokes, onChange }: MarkerLayerProps) {
  const svgRef = useRef<SVGSVGElement>(null)
  const [draft, setDraft] = useState<Stroke | null>(null)
  const drawing = useRef(false)

  const toBoard = (e: ReactPointerEvent): [number, number] | null => {
    const svg = svgRef.current
    const ctm = svg?.getScreenCTM()
    if (!svg || !ctm) return null
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse())
    return [Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10]
  }

  const eraseAt = (p: [number, number]) => {
    const hit = (s: Stroke) => s.points.some(([x, y]) => Math.hypot(x - p[0], y - p[1]) < (s.tool === 'highlight' ? 12 : 9))
    if (strokes.some(hit)) onChange(strokes.filter((s) => !hit(s)))
  }

  const onDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!tool) return
    const p = toBoard(e)
    if (!p) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drawing.current = true
    if (tool === 'eraser') eraseAt(p)
    else setDraft({ tool, points: [p] })
  }

  const onMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!drawing.current || !tool) return
    const p = toBoard(e)
    if (!p) return
    if (tool === 'eraser') return eraseAt(p)
    setDraft((d) => {
      if (!d) return d
      const [lx, ly] = d.points[d.points.length - 1]
      return Math.hypot(p[0] - lx, p[1] - ly) < 1.2 ? d : { ...d, points: [...d.points, p] }
    })
  }

  const onUp = () => {
    drawing.current = false
    if (draft && draft.points.length > 0) onChange([...strokes, draft])
    setDraft(null)
  }

  const all = draft ? [...strokes, draft] : strokes

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${BOARD_W} ${BOARD_H}`}
      className="absolute inset-0 h-full w-full"
      style={{
        pointerEvents: tool ? 'auto' : 'none',
        touchAction: tool ? 'none' : 'auto',
        cursor: tool === 'eraser' ? 'cell' : tool ? 'crosshair' : 'default',
      }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      aria-label={tool ? L('Слой для пометок: рисуй поверх схемы', 'Шар для позначок: малюй поверх схеми') : undefined}
      aria-hidden={!tool}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {all.map((s, i) => {
        const st = STYLE[s.tool]
        return (
          <path
            key={i}
            d={toPath(s.points)}
            stroke={st.color}
            strokeWidth={st.width}
            strokeOpacity={st.opacity}
            style={s.tool === 'highlight' ? { mixBlendMode: 'multiply' } : undefined}
          />
        )
      })}
    </svg>
  )
}

interface MarkerToolbarProps {
  tool: MarkerTool | null
  onTool: (tool: MarkerTool | null) => void
  canClear: boolean
  onClear: () => void
}

const tools = (): { id: MarkerTool; label: string; icon: typeof PenLine; dot?: string }[] => [
  { id: 'pen', label: L('Голубой маркер', 'Блакитний маркер'), icon: PenLine, dot: '#38BDF8' },
  { id: 'highlight', label: L('Жёлтый хайлайтер', 'Жовтий хайлайтер'), icon: Highlighter, dot: '#FACC15' },
  { id: 'eraser', label: L('Ластик', 'Гумка'), icon: Eraser },
]

/** Панель инструментов маркера. Повторное нажатие на инструмент выключает рисование. */
export function MarkerToolbar({ tool, onTool, canClear, onClear }: MarkerToolbarProps) {
  return (
    <div
      className="flex items-center gap-1 rounded-2xl border border-cloud-soft bg-white p-1 shadow-soft"
      role="toolbar"
      aria-label={L('Маркер', 'Маркер')}
    >
      {tools().map(({ id, label, icon: Icon, dot }) => {
        const active = tool === id
        return (
          <button
            key={id}
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={active}
            onClick={() => onTool(active ? null : id)}
            className="relative grid h-10 w-10 place-items-center rounded-xl"
          >
            {active && (
              <motion.span
                layoutId="marker-tool"
                className="absolute inset-0 rounded-xl bg-cloud-soft"
                transition={spring.bouncy}
              />
            )}
            <Icon className={`relative h-[18px] w-[18px] ${active ? 'text-cloud-deep' : 'text-ink-muted'}`} strokeWidth={2.4} />
            {dot && (
              <span
                className="absolute bottom-1.5 right-1.5 h-2 w-2 rounded-full ring-2 ring-white"
                style={{ background: dot }}
              />
            )}
          </button>
        )
      })}
      <span className="mx-0.5 h-6 w-px bg-cloud-soft" aria-hidden />
      <button
        type="button"
        title={L('Стереть все пометки на слайде', 'Стерти всі позначки на слайді')}
        aria-label={L('Стереть все пометки на слайде', 'Стерти всі позначки на слайді')}
        onClick={onClear}
        disabled={!canClear}
        className="grid h-10 w-10 place-items-center rounded-xl text-ink-muted hover:text-rose-500 disabled:opacity-30"
      >
        <Trash2 className="h-[18px] w-[18px]" strokeWidth={2.4} />
      </button>
    </div>
  )
}
