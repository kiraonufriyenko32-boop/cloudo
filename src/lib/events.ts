/** Крошечная шина событий интерфейса (без лишних перерисовок через state). */
const HOME_RECEIVE = 'cloudo:home-receive'

/** Карточка итогов «прилетела» в иконку «Главная» — иконка может отыграть отскок. */
export function emitHomeReceive() {
  window.dispatchEvent(new Event(HOME_RECEIVE))
}

export function onHomeReceive(handler: () => void): () => void {
  window.addEventListener(HOME_RECEIVE, handler)
  return () => window.removeEventListener(HOME_RECEIVE, handler)
}

/**
 * Иконка вкладки — цель полёта карточки итогов. Иконок две (нижняя капсула на телефоне и левый
 * сайдбар на ПК), а видна только одна — берём ту, у которой есть реальный размер на экране.
 */
export function getTabIconRect(tabId: string): DOMRect | null {
  const nodes = document.querySelectorAll<HTMLElement>(`[data-tab-icon="${tabId}"]`)
  for (const el of nodes) {
    const r = el.getBoundingClientRect()
    if (r.width > 0 && r.height > 0) return r
  }
  return null
}
