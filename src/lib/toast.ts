/** Лёгкие уведомления без лишнего состояния в React-дереве. */
export interface ToastData {
  id: number
  title: string
  text?: string
  tone?: 'info' | 'success'
  /** Кнопка-действие внутри уведомления */
  action?: { label: string; onClick: () => void }
}

type Listener = (toast: ToastData) => void
const listeners = new Set<Listener>()
let counter = 0

export function showToast(toast: Omit<ToastData, 'id'>) {
  const data = { ...toast, id: ++counter }
  listeners.forEach((l) => l(data))
}

export function onToast(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
