import { KnowexMark } from './Logo'

export type MascotMood = 'idle' | 'think' | 'happy' | 'sad'

interface MascotProps {
  mood?: MascotMood
  size?: number
  scholar?: boolean
  className?: string
}

/** Знак Knowex у плитці — без обличчя й руху. */
export function Mascot({ size = 88, className = '' }: MascotProps) {
  const box = Math.round(size * 0.6)
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-xl border border-line bg-paper text-brand ${className}`}
      style={{ width: box, height: box }}
      aria-hidden
    >
      <KnowexMark className="w-[62%]" title={undefined} />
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
