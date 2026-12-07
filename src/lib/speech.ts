import { useEffect, useState } from 'react'

/**
 * Озвучка доски через window.speechSynthesis.
 * Безопасно везде: если синтеза речи нет (или он падает) — все функции становятся тихими no-op,
 * а интерфейс показывает, что озвучка недоступна.
 */

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function'
}

let cachedVoice: SpeechSynthesisVoice | null | undefined

function pickVoice(): SpeechSynthesisVoice | null {
  if (cachedVoice !== undefined && cachedVoice !== null) return cachedVoice
  try {
    const voices = window.speechSynthesis.getVoices()
    // Учебный контент — на украинском, поэтому ищем украинский голос.
    const uk = voices.filter((v) => v.lang?.toLowerCase().startsWith('uk'))
    // Предпочитаем «естественные» / Google / облачные голоса — они звучат мягче.
    cachedVoice =
      uk.find((v) => /natural|neural|google|online/i.test(v.name)) ?? uk.find((v) => v.localService) ?? uk[0] ?? null
    return cachedVoice
  } catch {
    return null
  }
}

/** Убираем всё, что синтезатор прочитает странно: кавычки-ёлочки, стрелки, индексы. */
function toSpeakable(text: string): string {
  return text
    .replace(/[«»"]/g, '')
    .replace(/→/g, ', потім ')
    .replace(/≈/g, 'приблизно ')
    .replace(/≠/g, ' не дорівнює ')
    .replace(/[₀-₉]/g, (d) => String('₀₁₂₃₄₅₆₇₈₉'.indexOf(d)))
    .replace(/\s+/g, ' ')
    .trim()
}

let currentToken = 0
const speakingListeners = new Set<(speaking: boolean) => void>()
let speaking = false

function setSpeaking(v: boolean) {
  if (speaking === v) return
  speaking = v
  speakingListeners.forEach((l) => l(v))
}

/** Прочитать текст. Предыдущая фраза прерывается. */
export function speak(text: string) {
  if (!isSpeechSupported()) return
  try {
    const synth = window.speechSynthesis
    synth.cancel()
    const token = ++currentToken
    const u = new SpeechSynthesisUtterance(toSpeakable(text))
    u.lang = 'uk-UA'
    u.rate = 1
    u.pitch = 1.05
    const voice = pickVoice()
    if (voice) u.voice = voice
    u.onstart = () => token === currentToken && setSpeaking(true)
    u.onend = () => token === currentToken && setSpeaking(false)
    u.onerror = () => token === currentToken && setSpeaking(false)
    synth.speak(u)
    // Chrome иногда «засыпает» на паузе после cancel — мягко будим.
    if (synth.paused) synth.resume()
  } catch {
    setSpeaking(false)
  }
}

export function stopSpeaking() {
  currentToken++
  setSpeaking(false)
  if (!isSpeechSupported()) return
  try {
    window.speechSynthesis.cancel()
  } catch {
    /* ничего страшного */
  }
}

/** Говорит ли синтезатор прямо сейчас — для анимации волны. */
export function useSpeaking(): boolean {
  const [value, setValue] = useState(speaking)
  useEffect(() => {
    speakingListeners.add(setValue)
    return () => {
      speakingListeners.delete(setValue)
    }
  }, [])
  return value
}

// Голоса в Chrome загружаются асинхронно — сбрасываем кэш, когда список обновился.
if (isSpeechSupported()) {
  try {
    window.speechSynthesis.addEventListener('voiceschanged', () => {
      cachedVoice = undefined
    })
  } catch {
    /* старые браузеры без addEventListener на speechSynthesis */
  }
}
