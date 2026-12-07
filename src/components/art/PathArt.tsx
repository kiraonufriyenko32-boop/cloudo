import type { CSSProperties, ReactNode } from 'react'
import { Mascot } from './Mascot'

/**
 * Тематические иллюстрации вдоль тропинки монеток. Набор зависит от предмета курса,
 * каждая иллюстрация мягко покачивается (CSS, только transform — без нагрузки на отрисовку).
 */

export type ArtTheme = 'biology' | 'math' | 'science' | 'general'

const THEMES: { theme: ArtTheme; re: RegExp }[] = [
  { theme: 'biology', re: /біолог|биолог|клітин|клетк|ботан|зоолог|анатом|генет|екол|экол|рослин|растен/i },
  { theme: 'math', re: /матем|алгебр|геометр|тригоном|рівнян|уравнен|функці|дроб|інтеграл|интеграл/i },
  { theme: 'science', re: /фізик|физик|хімі|хими|молекул|атом|електр|электр|механік|механик|оптик/i },
]

export function themeOf(title: string): ArtTheme {
  return THEMES.find((t) => t.re.test(title))?.theme ?? 'general'
}

/** Svg-обёртка 100×100 */
const Svg = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 100 100" className="h-full w-full overflow-visible" aria-hidden>
    {children}
  </svg>
)

const Shadow = () => <ellipse cx="50" cy="94" rx="26" ry="4" fill="#0284C7" opacity="0.1" />

// ---------- Биология ----------
const Cell = () => (
  <Svg>
    <Shadow />
    <ellipse cx="50" cy="50" rx="40" ry="36" fill="#BBF7D0" stroke="#22C55E" strokeWidth="4" />
    <ellipse cx="54" cy="52" rx="15" ry="13" fill="#C4B5FD" stroke="#7C3AED" strokeWidth="3.5" />
    <circle cx="57" cy="49" r="5" fill="#7C3AED" />
    <ellipse cx="27" cy="38" rx="7" ry="4" fill="#FDBA74" stroke="#EA580C" strokeWidth="2" transform="rotate(-25 27 38)" />
    <circle cx="30" cy="64" r="3" fill="#22C55E" />
    <circle cx="74" cy="32" r="2.5" fill="#22C55E" />
    <circle cx="76" cy="68" r="3.5" fill="#22C55E" />
    <path d="M22 30 C28 22 38 18 46 18" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" fill="none" opacity="0.8" />
  </Svg>
)

const Dna = () => (
  <Svg>
    <Shadow />
    {Array.from({ length: 7 }, (_, i) => {
      const y = 14 + i * 11
      const x = 22 * Math.sin(i * 0.9)
      return (
        <line
          key={i}
          x1={50 - x}
          y1={y}
          x2={50 + x}
          y2={y}
          stroke={i % 2 ? '#F472B6' : '#38BDF8'}
          strokeWidth="4"
          strokeLinecap="round"
        />
      )
    })}
    <path d="M50 10 C78 22 78 40 50 52 C22 64 22 80 50 90" stroke="#0284C7" strokeWidth="5" fill="none" strokeLinecap="round" />
    <path d="M50 10 C22 22 22 40 50 52 C78 64 78 80 50 90" stroke="#7C3AED" strokeWidth="5" fill="none" strokeLinecap="round" />
  </Svg>
)

const Sprout = () => (
  <Svg>
    <Shadow />
    <path d="M28 66 H72 L66 92 H34 Z" fill="#FB923C" stroke="#C2410C" strokeWidth="3" strokeLinejoin="round" />
    <rect x="24" y="60" width="52" height="10" rx="4" fill="#FDBA74" stroke="#C2410C" strokeWidth="3" />
    <path d="M50 60 C50 46 50 38 52 26" stroke="#16A34A" strokeWidth="4" strokeLinecap="round" fill="none" />
    <path
      d="M51 40 C38 40 28 32 26 20 C40 18 50 26 51 40 Z"
      fill="#4ADE80"
      stroke="#16A34A"
      strokeWidth="3"
      strokeLinejoin="round"
    />
    <path
      d="M52 30 C62 22 74 22 80 28 C72 38 60 38 52 30 Z"
      fill="#86EFAC"
      stroke="#16A34A"
      strokeWidth="3"
      strokeLinejoin="round"
    />
  </Svg>
)

const Mitochondrion = () => (
  <Svg>
    <Shadow />
    <ellipse cx="50" cy="52" rx="42" ry="26" fill="#FED7AA" stroke="#EA580C" strokeWidth="4" transform="rotate(-18 50 52)" />
    <path
      d="M20 62 C26 44 32 44 34 58 C36 72 44 70 46 54 C48 38 56 38 58 54 C60 70 68 68 70 52 C72 38 78 38 82 46"
      stroke="#EA580C"
      strokeWidth="3.5"
      fill="none"
      strokeLinecap="round"
      transform="rotate(-18 50 52)"
    />
  </Svg>
)

// ---------- Математика ----------
/** Объёмная буква: основной цвет + тёмная «фаска» снизу-справа */
const Letter = ({ char, fill, side }: { char: string; fill: string; side: string }) => (
  <Svg>
    <Shadow />
    <text x="54" y="80" textAnchor="middle" fontSize="80" fontWeight="900" fontFamily="Nunito, sans-serif" fill={side}>
      {char}
    </text>
    <text
      x="50"
      y="74"
      textAnchor="middle"
      fontSize="80"
      fontWeight="900"
      fontFamily="Nunito, sans-serif"
      fill={fill}
      stroke={side}
      strokeWidth="2"
    >
      {char}
    </text>
  </Svg>
)

const Shapes = () => (
  <Svg>
    <Shadow />
    <path d="M30 14 L54 54 H6 Z" fill="#FDE68A" stroke="#D97706" strokeWidth="3.5" strokeLinejoin="round" />
    <circle cx="70" cy="34" r="18" fill="#BAE6FD" stroke="#0284C7" strokeWidth="3.5" />
    <rect
      x="36"
      y="56"
      width="32"
      height="32"
      rx="5"
      fill="#DDD6FE"
      stroke="#7C3AED"
      strokeWidth="3.5"
      transform="rotate(-10 52 72)"
    />
  </Svg>
)

// ---------- Физика / химия ----------
const Flask = () => (
  <Svg>
    <Shadow />
    <path
      d="M40 10 H60 M43 10 V38 L18 82 Q16 90 25 90 H75 Q84 90 82 82 L57 38 V10"
      fill="#FFFFFF"
      stroke="#0284C7"
      strokeWidth="4"
      strokeLinejoin="round"
    />
    <path d="M30 62 H70 L80 82 Q82 88 75 88 H25 Q18 88 20 82 Z" fill="#A78BFA" />
    {[
      { cx: 42, cy: 74, r: 3.5, d: '0s' },
      { cx: 56, cy: 78, r: 2.5, d: '0.8s' },
      { cx: 50, cy: 70, r: 3, d: '1.5s' },
    ].map((b) => (
      <circle
        key={b.d}
        className="anim-bubble"
        style={{ '--bubble-delay': b.d } as CSSProperties}
        cx={b.cx}
        cy={b.cy}
        r={b.r}
        fill="#FFFFFF"
      />
    ))}
  </Svg>
)

const Atom = () => (
  <Svg>
    <Shadow />
    {[0, 60, 120].map((a) => (
      <ellipse
        key={a}
        cx="50"
        cy="50"
        rx="40"
        ry="14"
        fill="none"
        stroke="#38BDF8"
        strokeWidth="3.5"
        transform={`rotate(${a} 50 50)`}
      />
    ))}
    <circle cx="50" cy="50" r="9" fill="#F43F5E" stroke="#BE123C" strokeWidth="2.5" />
    <circle cx="90" cy="50" r="5" fill="#0284C7" />
    <circle cx="30" cy="85" r="5" fill="#0284C7" />
    <circle cx="30" cy="15" r="5" fill="#0284C7" />
  </Svg>
)

const Bolt = () => (
  <Svg>
    <Shadow />
    <path d="M58 6 L22 56 H46 L38 92 L78 38 H54 Z" fill="#FACC15" stroke="#CA8A04" strokeWidth="4" strokeLinejoin="round" />
    <path d="M52 16 L34 46" stroke="#FEF9C3" strokeWidth="4" strokeLinecap="round" />
  </Svg>
)

const Water = () => (
  <Svg>
    <Shadow />
    <line x1="50" y1="52" x2="22" y2="74" stroke="#94A3B8" strokeWidth="6" />
    <line x1="50" y1="52" x2="78" y2="74" stroke="#94A3B8" strokeWidth="6" />
    <circle cx="50" cy="48" r="22" fill="#F87171" stroke="#DC2626" strokeWidth="3.5" />
    <circle cx="22" cy="76" r="13" fill="#FFFFFF" stroke="#38BDF8" strokeWidth="3.5" />
    <circle cx="78" cy="76" r="13" fill="#FFFFFF" stroke="#38BDF8" strokeWidth="3.5" />
    <text x="50" y="56" textAnchor="middle" fontSize="22" fontWeight="900" fill="#FFFFFF" fontFamily="Nunito, sans-serif">
      O
    </text>
    <text x="22" y="82" textAnchor="middle" fontSize="15" fontWeight="900" fill="#0284C7" fontFamily="Nunito, sans-serif">
      H
    </text>
    <text x="78" y="82" textAnchor="middle" fontSize="15" fontWeight="900" fill="#0284C7" fontFamily="Nunito, sans-serif">
      H
    </text>
  </Svg>
)

// ---------- Общие ----------
const Globe = () => (
  <Svg>
    <Shadow />
    <path d="M50 88 V96 M36 96 H64" stroke="#64748B" strokeWidth="4" strokeLinecap="round" />
    <path d="M18 46 A34 34 0 0 0 82 66" stroke="#64748B" strokeWidth="4" fill="none" strokeLinecap="round" />
    <circle cx="50" cy="46" r="30" fill="#7DD3FC" stroke="#0284C7" strokeWidth="3.5" />
    <path
      d="M34 28 C42 30 40 40 48 42 C56 44 52 54 44 56 C38 58 34 50 30 46 Z"
      fill="#4ADE80"
      stroke="#16A34A"
      strokeWidth="2.5"
    />
    <path d="M60 24 C68 28 74 36 72 44 C66 42 62 36 58 32 Z" fill="#4ADE80" stroke="#16A34A" strokeWidth="2.5" />
    <path d="M58 58 C64 56 70 60 66 68 C60 70 56 64 58 58 Z" fill="#4ADE80" stroke="#16A34A" strokeWidth="2.5" />
  </Svg>
)

const Stars = () => (
  <Svg>
    <Shadow />
    <path
      d="M40 12 L48 34 L72 35 L53 49 L60 72 L40 58 L20 72 L27 49 L8 35 L32 34 Z"
      fill="#FACC15"
      stroke="#CA8A04"
      strokeWidth="3.5"
      strokeLinejoin="round"
    />
    <path
      d="M78 56 L82 66 L93 67 L85 74 L88 85 L78 79 L68 85 L71 74 L63 67 L74 66 Z"
      fill="#FDE68A"
      stroke="#CA8A04"
      strokeWidth="3"
      strokeLinejoin="round"
    />
  </Svg>
)

const MascotArt = () => <Mascot scholar size={100} mood="idle" />

const SETS: Record<ArtTheme, (() => ReactNode)[]> = {
  biology: [Cell, Dna, Sprout, Mitochondrion],
  math: [
    () => <Letter char="X" fill="#38BDF8" side="#0369A1" />,
    () => <Letter char="π" fill="#FB923C" side="#C2410C" />,
    Shapes,
    () => <Letter char="Y" fill="#A78BFA" side="#6D28D9" />,
  ],
  science: [Flask, Atom, Bolt, Water],
  general: [MascotArt, Globe, Stars],
}

/** Иллюстрация №n для темы (по кругу). */
export function PathIllustration({ theme, n }: { theme: ArtTheme; n: number }) {
  const set = SETS[theme]
  const Art = set[n % set.length]
  return (
    <div
      className="anim-sway h-full w-full"
      style={{ '--sway-dur': `${4.4 + (n % 3) * 0.8}s`, '--sway-delay': `${-n * 1.3}s` } as CSSProperties}
    >
      <Art />
    </div>
  )
}
