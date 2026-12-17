import { useEffect } from 'react'
import App from './CloudoApp'
import { resumePending } from '../lib/aiQueue'
import { initSound } from '../lib/sound'
import { useAppState } from '../lib/store'

/**
 * Browser-only entry of Cloudo (the former main.tsx). The store reads localStorage when its
 * module loads, so the route imports this file lazily and renders it only in the browser.
 */
export default function CloudoRoot() {
  // При смене языка приложение перемонтируется — все тексты сразу на новом языке.
  const lang = useAppState((s) => s.settings.lang)

  useEffect(() => {
    initSound()
    // Если в прошлый раз Claude не успел дописать уроки — продолжаем в фоне.
    void resumePending()
  }, [])

  return <App key={lang} />
}
