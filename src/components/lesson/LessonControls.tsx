import { L } from '../../lib/i18n'
import { motion } from 'framer-motion'
import { Volume2, VolumeX } from 'lucide-react'
import type { ReactNode } from 'react'
import { TONES, type Tone } from '../../lib/content/types'
import { spring } from '../../lib/motion'
import { playPop } from '../../lib/sound'
import { isSpeechSupported, useSpeaking } from '../../lib/speech'

/** Круглая кнопка-иконка в шапке урока. */
export function RoundButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <motion.button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      whileTap={{ scale: 0.9 }}
      transition={spring.snappy}
      className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-cloud-mist text-ink-muted hover:text-cloud-deep"
    >
      {children}
    </motion.button>
  )
}

/** Переключатель тона: «Дружелюбный репетитор» / «На мемах и сплетнях». */
export function ToneSwitch({ value, onChange }: { value: Tone; onChange: (t: Tone) => void }) {
  return (
    <div role="radiogroup" aria-label={L('Тон объяснения', 'Тон пояснення')} className="flex rounded-2xl bg-cloud-mist p-1">
      {TONES.map((t) => {
        const active = t.id === value
        return (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={active}
            title={t.label}
            onClick={() => {
              if (active) return
              playPop()
              onChange(t.id)
            }}
            className="relative min-h-[40px] rounded-xl px-3 text-[13px] font-extrabold sm:px-4 sm:text-[14px]"
          >
            {active && (
              <motion.span
                layoutId="tone-pill"
                className="absolute inset-0 rounded-xl bg-white shadow-soft"
                transition={spring.bouncy}
              />
            )}
            <span className={`relative whitespace-nowrap ${active ? 'text-cloud-deep' : 'text-ink-faint'}`}>
              <span className="lg:hidden">{t.short}</span>
              <span className="hidden lg:inline">{t.label}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}

/** Кнопка озвучки с анимацией «говорящей волны». Если синтеза речи нет — честно неактивна. */
export function VoiceButton({ enabled, onToggle }: { enabled: boolean; onToggle: () => void }) {
  const supported = isSpeechSupported()
  const speaking = useSpeaking()
  const label = !supported
    ? L('Озвучка недоступна в этом браузере', 'Озвучення недоступне в цьому браузері')
    : enabled
      ? L('Выключить озвучку', 'Вимкнути озвучення')
      : L('Включить озвучку', 'Увімкнути озвучення')

  return (
    <motion.button
      type="button"
      onClick={supported ? onToggle : undefined}
      disabled={!supported}
      aria-pressed={enabled}
      aria-label={label}
      title={label}
      whileTap={supported ? { scale: 0.92 } : undefined}
      transition={spring.snappy}
      className={`flex h-11 shrink-0 items-center gap-1.5 rounded-2xl px-3 transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
        enabled ? 'bg-cloud-accent text-white shadow-button' : 'bg-cloud-mist text-ink-muted hover:text-cloud-deep'
      }`}
    >
      {enabled ? <Volume2 className="h-5 w-5" strokeWidth={2.4} /> : <VolumeX className="h-5 w-5" strokeWidth={2.4} />}
      <span className="flex h-5 items-center gap-[3px]" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <motion.span
            key={i}
            className={`w-[3px] rounded-full ${enabled ? 'bg-white' : 'bg-ink-faint/60'}`}
            initial={false}
            animate={
              enabled && speaking
                ? {
                    height: [6, 18, 8, 14, 6],
                    transition: { duration: 0.9, repeat: Infinity, delay: i * 0.12, ease: 'easeInOut' },
                  }
                : { height: enabled ? [10, 6, 12, 8][i] : 4, transition: { duration: 0.2 } }
            }
          />
        ))}
      </span>
    </motion.button>
  )
}
