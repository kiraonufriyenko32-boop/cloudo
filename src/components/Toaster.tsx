import { L } from '../lib/i18n'
import { AnimatePresence, motion } from 'framer-motion'
import { CircleCheck, Info, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { spring } from '../lib/motion'
import { onToast, type ToastData } from '../lib/toast'

const LIFETIME_MS = 7000

/** Аккуратные уведомления сверху по центру (например, о демо-режиме). */
export function Toaster() {
  const [toasts, setToasts] = useState<ToastData[]>([])

  useEffect(
    () =>
      onToast((t) => {
        setToasts((list) => [...list.slice(-2), t])
        window.setTimeout(() => setToasts((list) => list.filter((x) => x.id !== t.id)), LIFETIME_MS)
      }),
    [],
  )

  const dismiss = (id: number) => setToasts((list) => list.filter((x) => x.id !== id))

  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-0 z-[60] flex flex-col items-center gap-2 px-4"
      style={{ paddingTop: 'calc(env(safe-area-inset-top) + 72px)' }}
      aria-live="polite"
    >
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: -16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.96 }}
            transition={spring.soft}
            role="status"
            className="pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-2xl border border-cloud-soft bg-white p-4 shadow-float"
          >
            <span className="mt-0.5 shrink-0">
              {t.tone === 'success' ? (
                <CircleCheck className="h-5 w-5 text-cloud-accent" strokeWidth={2.4} />
              ) : (
                <Info className="h-5 w-5 text-cloud-accent" strokeWidth={2.4} />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-extrabold text-ink">{t.title}</p>
              {t.text && <p className="mt-0.5 text-[14px] leading-snug text-ink-muted">{t.text}</p>}
              {t.action && (
                <button
                  type="button"
                  onClick={() => {
                    t.action?.onClick()
                    dismiss(t.id)
                  }}
                  className="mt-2 min-h-[32px] rounded-full bg-cloud-mist px-3 text-[13px] font-extrabold text-cloud-deep hover:bg-cloud-soft"
                >
                  {t.action.label}
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              aria-label={L('Скрыть уведомление', 'Сховати сповіщення')}
              className="-m-1 grid h-9 w-9 shrink-0 place-items-center rounded-xl text-ink-faint hover:text-ink"
            >
              <X className="h-4 w-4" strokeWidth={2.6} />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
