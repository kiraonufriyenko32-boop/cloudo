import { L } from '../lib/i18n'
import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'
import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { spring } from '../lib/motion'

interface SheetProps {
  open: boolean
  onClose: () => void
  title: string
  eyebrow?: string
  children: ReactNode
}

/** Шторка: на телефоне выезжает снизу, на планшете и компьютере — карточка по центру. */
export function Sheet({ open, onClose, title, eyebrow, children }: SheetProps) {
  const titleId = useId()
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    panelRef.current?.focus()
    // Esc закрывает шторку, даже если фокус ушёл из неё (например, удалённая кнопка).
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      onClose()
      return
    }
    if (e.key !== 'Tab' || !panelRef.current) return
    const items = panelRef.current.querySelectorAll<HTMLElement>('button:not([disabled])')
    if (items.length === 0) return
    const first = items[0]
    const last = items[items.length - 1]
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }

  // Портал в body: экраны анимируются через transform, а fixed внутри transform «прилипает» к родителю.
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6">
          <motion.div
            className="absolute inset-0 bg-sky-950/25"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
          />
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            onKeyDown={onKeyDown}
            className="relative w-full max-w-md rounded-t-3xl bg-white p-6 shadow-float outline-none md:rounded-3xl"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 24px)' }}
            initial={{ y: 60, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 60, opacity: 0, scale: 0.98 }}
            transition={spring.soft}
          >
            <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-cloud-soft md:hidden" aria-hidden />
            <div className="mb-4 flex items-start justify-between gap-4">
              <div className="min-w-0">
                {eyebrow && <p className="mb-1 text-[13px] font-extrabold text-cloud-accent">{eyebrow}</p>}
                <h2 id={titleId} className="text-2xl font-extrabold leading-tight tracking-tight text-ink [text-wrap:balance]">
                  {title}
                </h2>
              </div>
              <motion.button
                type="button"
                onClick={onClose}
                aria-label={L('Закрыть', 'Закрити')}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-cloud-mist text-ink-muted hover:text-cloud-deep"
                whileTap={{ scale: 0.9 }}
                transition={spring.snappy}
              >
                <X className="h-5 w-5" strokeWidth={2.5} />
              </motion.button>
            </div>
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
