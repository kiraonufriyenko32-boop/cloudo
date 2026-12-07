import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { resumePending } from './lib/aiQueue'
import { initSound } from './lib/sound'
import { useAppState } from './lib/store'

initSound()
// Если в прошлый раз Gemini не успел дописать уроки — продолжаем в фоне.
void resumePending()

/** При смене языка приложение перемонтируется — все тексты сразу на новом языке. */
function Root() {
  const lang = useAppState((s) => s.settings.lang)
  return <App key={lang} />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)
