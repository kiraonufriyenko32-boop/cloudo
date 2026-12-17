import { Cloud } from 'lucide-react'

export type MascotMood = 'idle' | 'think' | 'happy' | 'sad'

interface MascotProps {
  mood?: MascotMood
  size?: number
  scholar?: boolean
  className?: string
}

/** Знак Cloudo: спокойное облачко в плитке, без лица и движения. */
export function Mascot({ size = 88, className = '' }: MascotProps) {
  const box = Math.round(size * 0.6)
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-xl border border-line bg-paper text-brand ${className}`}
      style={{ width: box, height: box }}
      aria-hidden
    >
      <Cloud style={{ width: box * 0.5, height: box * 0.5 }} strokeWidth={1.5} />
    </span>
  )
}

/** Короткая подсказка над заданием — обычная строка текста. */
export function MascotSays({ text }: { mood: MascotMood; text: string; size?: number }) {
  return (
    <p className="text-[13px] font-medium text-ink-muted" aria-live="polite">
      {text}
    </p>
  )
}
