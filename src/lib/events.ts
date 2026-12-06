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

/** DOM-узел иконки вкладки — цель полёта карточки итогов. */
export function getTabIconRect(tabId: string): DOMRect | null {
  const el = document.querySelector<HTMLElement>(`[data-tab-icon="${tabId}"]`)
  return el ? el.getBoundingClientRect() : null
}
