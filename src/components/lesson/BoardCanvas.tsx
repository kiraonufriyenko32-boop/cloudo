import { L } from '../../lib/i18n'
import { MotionConfig, motion } from 'framer-motion'
import { memo, useId } from 'react'
import { BOARD_H, BOARD_W, type Shape, type ShapeColor } from '../../lib/content/types'

const COLORS: Record<ShapeColor, string> = {
  sky: '#38BDF8',
  deep: '#0284C7',
  ink: '#1E293B',
  muted: '#94A3B8',
  coral: '#FB7185',
  mint: '#34D399',
  amber: '#F59E0B',
}

const DRAW_S = 0.55 // время отрисовки одного контура
const GAP_S = 0.16 // пауза между примитивами — схема «рисуется» по очереди

interface BoardCanvasProps {
  shapes: Shape[]
  /** Меняется при смене шага — схема рисуется заново */
  drawKey: string
  /** Сразу готовая схема, без анимации отрисовки (шпаргалка) */
  instant?: boolean
  /** Готовая очищенная SVG-схема от ИИ — рисуется вместо shapes */
  svg?: string
}

/** Живая схема на доске: контуры прорисовываются (pathLength 0 → 1), подписи проявляются от руки. */
export const BoardCanvas = memo(function BoardCanvas({ shapes, drawKey, instant, svg }: BoardCanvasProps) {
  if (svg) return <SvgScheme svg={svg} drawKey={drawKey} instant={instant} />
  return (
    <MotionConfig transition={instant ? { duration: 0, delay: 0 } : undefined}>
      <svg
        key={drawKey}
        viewBox={`0 0 ${BOARD_W} ${BOARD_H}`}
        className="h-full w-full overflow-visible"
        role="img"
        aria-label={L('Схема к объяснению', 'Схема до пояснення')}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {shapes.map((shape, i) => (
          <ShapeView key={i} shape={shape} delay={instant ? 0 : 0.15 + i * GAP_S} instant={instant} />
        ))}
      </svg>
    </MotionConfig>
  )
})

function ShapeView({ shape, delay, instant }: { shape: Shape; delay: number; instant?: boolean }) {
  const color = COLORS[shape.color ?? 'deep']
  const draw = {
    initial: instant ? (false as const) : { pathLength: 0, opacity: 0 },
    animate: { pathLength: 1, opacity: 1 },
    transition: { pathLength: { duration: DRAW_S, delay, ease: 'easeInOut' as const }, opacity: { duration: 0.01, delay } },
  }
  const fill = shape.fill
    ? {
        fill: color,
        initial: instant ? (false as const) : { fillOpacity: 0 },
        animate: { fillOpacity: 0.16 },
        transition: { fillOpacity: { duration: 0.4, delay: delay + DRAW_S * 0.7 } },
      }
    : null
  const common = { stroke: color, strokeWidth: 2.5 }

  switch (shape.kind) {
    case 'circle':
      return (
        <g>
          {fill && <motion.circle cx={shape.x} cy={shape.y} r={shape.r} {...fill} />}
          <motion.circle cx={shape.x} cy={shape.y} r={shape.r} {...common} {...draw} />
        </g>
      )
    case 'ellipse':
      return (
        <g>
          {fill && <motion.ellipse cx={shape.x} cy={shape.y} rx={shape.w} ry={shape.h} {...fill} />}
          <motion.ellipse cx={shape.x} cy={shape.y} rx={shape.w} ry={shape.h} {...common} {...draw} />
        </g>
      )
    case 'rect': {
      const r = Math.max(0, Math.min(shape.r ?? 10, (shape.w ?? 0) / 2, (shape.h ?? 0) / 2))
      return (
        <g>
          {fill && <motion.rect x={shape.x} y={shape.y} width={shape.w} height={shape.h} rx={r} {...fill} />}
          <motion.rect x={shape.x} y={shape.y} width={shape.w} height={shape.h} rx={r} {...common} {...draw} />
        </g>
      )
    }
    case 'line':
      return <motion.line x1={shape.x} y1={shape.y} x2={shape.x2} y2={shape.y2} {...common} {...draw} />
    case 'arrow':
    case 'curve':
    case 'arc': {
      const x2 = shape.x2 ?? shape.x
      const y2 = shape.y2 ?? shape.y
      let d: string
      let fromX = shape.x
      let fromY = shape.y
      if (shape.kind === 'curve' || shape.kind === 'arc') {
        const dx = x2 - shape.x
        const dy = y2 - shape.y
        const len = Math.hypot(dx, dy) || 1
        const bend = shape.r ?? 30
        const cx = (shape.x + x2) / 2 + (-dy / len) * bend
        const cy = (shape.y + y2) / 2 + (dx / len) * bend
        d = `M ${shape.x} ${shape.y} Q ${cx} ${cy} ${x2} ${y2}`
        fromX = cx
        fromY = cy
      } else {
        d = `M ${shape.x} ${shape.y} L ${x2} ${y2}`
      }
      const angle = Math.atan2(y2 - fromY, x2 - fromX)
      const head = 10
      const wing = 0.5
      const hx1 = x2 - head * Math.cos(angle - wing)
      const hy1 = y2 - head * Math.sin(angle - wing)
      const hx2 = x2 - head * Math.cos(angle + wing)
      const hy2 = y2 - head * Math.sin(angle + wing)
      if (shape.kind === 'arc') return <motion.path d={d} {...common} {...draw} />
      return (
        <g>
          <motion.path d={d} {...common} {...draw} />
          <motion.path
            d={`M ${hx1} ${hy1} L ${x2} ${y2} L ${hx2} ${hy2}`}
            {...common}
            initial={instant ? false : { pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{
              pathLength: { duration: 0.2, delay: delay + DRAW_S },
              opacity: { duration: 0.01, delay: delay + DRAW_S },
            }}
          />
        </g>
      )
    }
    case 'dot':
      return (
        <motion.circle
          cx={shape.x}
          cy={shape.y}
          r={5}
          fill={color}
          initial={instant ? false : { scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay, type: 'spring', stiffness: 400, damping: 18 }}
          style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
        />
      )
    case 'text':
      return <HandText x={shape.x} y={shape.y} text={shape.text ?? ''} color={color} delay={delay} instant={instant} />
  }
}

/** Подпись «от руки»: проявляется слева направо, как будто её пишут маркером. Длинная — в две строки целыми словами. */
function HandText({
  x,
  y,
  text,
  color,
  delay,
  instant,
}: {
  x: number
  y: number
  text: string
  color: string
  delay: number
  instant?: boolean
}) {
  const lines = text.length > 22 ? splitInTwo(text) : [text]
  const longest = Math.max(...lines.map((l) => l.length))
  const size = lines.length > 1 ? 18 : 20
  const width = Math.max(20, longest * (size / 2))
  const id = `clip${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const duration = Math.min(1.1, 0.25 + text.length * 0.035)
  const top = lines.length > 1 ? y - 10 : y
  return (
    <g>
      <defs>
        <clipPath id={id}>
          <motion.rect
            x={x - width / 2 - 6}
            y={top - 24}
            height={34 + (lines.length - 1) * 20}
            initial={instant ? false : { width: 0 }}
            animate={{ width: width + 12 }}
            transition={{ duration, delay, ease: 'linear' }}
          />
        </clipPath>
      </defs>
      <text
        x={x}
        y={top}
        textAnchor="middle"
        fill={color}
        clipPath={`url(#${id})`}
        style={{ fontFamily: 'Caveat, Nunito, cursive', fontSize: size, fontWeight: 700 }}
      >
        {lines.map((line, i) => (
          <tspan key={i} x={x} dy={i === 0 ? 0 : 20}>
            {line}
          </tspan>
        ))}
      </text>
    </g>
  )
}

/** Разбить подпись на две строки по пробелу, ближайшему к середине (слова не режутся). */
function splitInTwo(text: string): string[] {
  const mid = text.length / 2
  let best = -1
  for (let i = 0; i < text.length; i++) {
    if (text[i] === ' ' && (best === -1 || Math.abs(i - mid) < Math.abs(best - mid))) best = i
  }
  return best === -1 ? [text] : [text.slice(0, best), text.slice(best + 1)]
}

/**
 * SVG-схема от ИИ. Разметка уже прошла белый список (lib/content/svg.ts), поэтому её можно
 * вставить как есть. Появление: контуры «прорисовываются», подписи проявляются чуть позже.
 */
function SvgScheme({ svg, drawKey, instant }: { svg: string; drawKey: string; instant?: boolean }) {
  return (
    <motion.div
      key={drawKey}
      role="img"
      aria-label={L('Схема к объяснению', 'Схема до пояснення')}
      className={`ai-scheme w-full ${instant ? '' : 'ai-scheme-draw'}`}
      initial={instant ? false : { opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.35, ease: 'easeOut' }}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  )
}
