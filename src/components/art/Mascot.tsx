import { motion } from 'framer-motion'

export type MascotMood = 'idle' | 'think' | 'happy' | 'sad'

interface MascotProps {
  mood?: MascotMood
  size?: number
  /** Очки и книжка — «учёный» вариант для иллюстраций */
  scholar?: boolean
  className?: string
}

/** Каждая эмоция — своё движение: покачивание, задумчивый наклон, прыжок радости, сочувственное «ох». */
const MOTION: Record<MascotMood, { animate: Record<string, number[]>; duration: number; repeat: number }> = {
  idle: { animate: { y: [0, -4, 0] }, duration: 2.6, repeat: Infinity },
  think: { animate: { rotate: [0, -6, 0, -6, 0] }, duration: 3.2, repeat: Infinity },
  happy: { animate: { y: [0, -16, 0, -8, 0], scale: [1, 1.06, 0.97, 1.03, 1] }, duration: 0.9, repeat: 0 },
  sad: { animate: { x: [0, -4, 4, -3, 3, 0] }, duration: 0.6, repeat: 0 },
}

/** Маскот Облачко Cloudo: живое облачко с лицом, эмоции меняют глаза, рот и движение. */
export function Mascot({ mood = 'idle', size = 88, scholar = false, className = '' }: MascotProps) {
  const m = MOTION[mood]
  return (
    <motion.div
      key={mood}
      className={`shrink-0 ${className}`}
      style={{ width: size, height: size }}
      animate={m.animate}
      transition={{ duration: m.duration, repeat: m.repeat, ease: 'easeInOut' }}
      aria-hidden
    >
      <svg viewBox="0 0 120 100" width={size} height={size} className="overflow-visible">
        <defs>
          <linearGradient id="mascot-body" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#FFFFFF" />
            <stop offset="1" stopColor="#DCF1FD" />
          </linearGradient>
        </defs>
        {/* тень */}
        <ellipse cx="60" cy="95" rx="34" ry="4.5" fill="#0284C7" opacity="0.12" />
        {/* тело-облачко с объёмной нижней кромкой */}
        <path
          d="M28 84 C12 84 6 70 14 60 C8 46 22 34 36 39 C40 22 62 16 74 28 C88 22 104 34 100 48 C114 52 114 76 98 84 Z"
          fill="#7DD3FC"
          transform="translate(0 4)"
        />
        <path
          d="M28 84 C12 84 6 70 14 60 C8 46 22 34 36 39 C40 22 62 16 74 28 C88 22 104 34 100 48 C114 52 114 76 98 84 Z"
          fill="url(#mascot-body)"
          stroke="#38BDF8"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        {/* блик */}
        <path d="M44 34 C50 28 60 27 66 31" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" fill="none" />
        {/* щёчки */}
        <ellipse cx="38" cy="66" rx="6" ry="3.5" fill="#FDA4AF" opacity={mood === 'sad' ? 0.35 : 0.7} />
        <ellipse cx="84" cy="66" rx="6" ry="3.5" fill="#FDA4AF" opacity={mood === 'sad' ? 0.35 : 0.7} />
        <Face mood={mood} />
        {scholar && (
          <g>
            {/* очки */}
            <circle cx="49" cy="55" r="9" fill="none" stroke="#1E293B" strokeWidth="2.6" />
            <circle cx="73" cy="55" r="9" fill="none" stroke="#1E293B" strokeWidth="2.6" />
            <path d="M58 55 H64" stroke="#1E293B" strokeWidth="2.6" />
            {/* книжка */}
            <path
              d="M40 82 L60 86 L80 82 L80 98 L60 102 L40 98 Z"
              fill="#F97316"
              stroke="#C2410C"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path d="M60 86 V102" stroke="#C2410C" strokeWidth="2" />
          </g>
        )}
      </svg>
    </motion.div>
  )
}

function Face({ mood }: { mood: MascotMood }) {
  switch (mood) {
    case 'happy':
      return (
        <g stroke="#1E293B" strokeWidth="3.4" strokeLinecap="round" fill="none">
          {/* глаза-дуги «^ ^» */}
          <path d="M43 56 Q49 49 55 56" />
          <path d="M67 56 Q73 49 79 56" />
          <path d="M50 66 Q61 79 72 66 Z" fill="#F43F5E" stroke="#1E293B" strokeLinejoin="round" />
          {/* искорки */}
          <path d="M104 30 l3 -7 l3 7 l7 3 l-7 3 l-3 7 l-3 -7 l-7 -3 Z" fill="#FACC15" stroke="none" />
          <path d="M14 30 l2 -5 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 Z" fill="#FACC15" stroke="none" />
        </g>
      )
    case 'sad':
      return (
        <g>
          <circle cx="49" cy="56" r="4.2" fill="#1E293B" />
          <circle cx="73" cy="56" r="4.2" fill="#1E293B" />
          <path d="M42 47 L54 50" stroke="#1E293B" strokeWidth="3" strokeLinecap="round" />
          <path d="M80 47 L68 50" stroke="#1E293B" strokeWidth="3" strokeLinecap="round" />
          <path d="M52 72 Q61 65 70 72" stroke="#1E293B" strokeWidth="3.4" strokeLinecap="round" fill="none" />
          {/* капелька */}
          <path d="M92 40 C92 40 87 47 87 50 A5 5 0 0 0 97 50 C97 47 92 40 92 40 Z" fill="#38BDF8" />
        </g>
      )
    case 'think':
      return (
        <g>
          <circle cx="49" cy="55" r="4.2" fill="#1E293B" />
          <circle cx="73" cy="55" r="4.2" fill="#1E293B" />
          <circle cx="50.5" cy="53.5" r="1.4" fill="#FFFFFF" />
          <circle cx="74.5" cy="53.5" r="1.4" fill="#FFFFFF" />
          <path d="M53 70 H69" stroke="#1E293B" strokeWidth="3.4" strokeLinecap="round" />
          {/* «...» размышления */}
          <circle cx="100" cy="30" r="3" fill="#38BDF8" />
          <circle cx="108" cy="22" r="4" fill="#38BDF8" />
          <circle cx="117" cy="12" r="5" fill="#38BDF8" />
        </g>
      )
    default:
      return (
        <g>
          <circle cx="49" cy="55" r="4.5" fill="#1E293B" />
          <circle cx="73" cy="55" r="4.5" fill="#1E293B" />
          <circle cx="50.6" cy="53.4" r="1.5" fill="#FFFFFF" />
          <circle cx="74.6" cy="53.4" r="1.5" fill="#FFFFFF" />
          <path d="M51 67 Q61 76 71 67" stroke="#1E293B" strokeWidth="3.4" strokeLinecap="round" fill="none" />
        </g>
      )
  }
}

/** Маскот с речевым облачком. */
export function MascotSays({ mood, text, size = 76 }: { mood: MascotMood; text: string; size?: number }) {
  return (
    <div className="flex items-end gap-2.5" aria-live="polite">
      <Mascot mood={mood} size={size} />
      <motion.div
        key={text}
        initial={{ opacity: 0, scale: 0.9, x: -6 }}
        animate={{ opacity: 1, scale: 1, x: 0 }}
        transition={{ type: 'spring', stiffness: 420, damping: 26 }}
        className="relative mb-3 min-w-0 rounded-2xl border-2 border-cloud-soft bg-white px-3.5 py-2.5 text-[14px] font-bold leading-snug text-ink shadow-soft"
      >
        {/* хвостик облачка-реплики */}
        <span
          className="absolute -left-[7px] bottom-3 h-3 w-3 rotate-45 border-b-2 border-l-2 border-cloud-soft bg-white"
          aria-hidden
        />
        {text}
      </motion.div>
    </div>
  )
}
