import { getAppState } from './store'

/**
 * Тихий звуковой движок Knowex на чистом Web Audio API — без mp3-файлов.
 *
 * Браузеры запрещают звук до первого действия пользователя. Поэтому AudioContext создаётся
 * только внутри первого жеста (pointerdown / keydown). До этого любые вызовы звука —
 * тихие no-op: никаких исключений и предупреждений в консоли.
 */

type Ctor = typeof AudioContext
let ctx: AudioContext | null = null
let master: GainNode | null = null
let unlocked = false

function getCtor(): Ctor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { AudioContext?: Ctor; webkitAudioContext?: Ctor }
  return w.AudioContext ?? w.webkitAudioContext ?? null
}

function unlock() {
  if (unlocked) return
  const AC = getCtor()
  if (!AC) return
  try {
    ctx = new AC()
    master = ctx.createGain()
    master.gain.value = 0.32
    master.connect(ctx.destination)
    unlocked = true
    void ctx.resume().catch(() => undefined)
  } catch {
    ctx = null
    master = null
  }
}

/** Вызывается один раз при старте приложения: ждём первого жеста пользователя. */
export function initSound() {
  if (typeof window === 'undefined') return
  const events = ['pointerdown', 'keydown', 'touchstart'] as const
  const handler = () => {
    unlock()
    if (unlocked) events.forEach((e) => window.removeEventListener(e, handler, true))
  }
  events.forEach((e) => window.addEventListener(e, handler, { capture: true, passive: true }))
}

/** Готовый к работе контекст или null (звук выключен / ещё не было жеста / не поддерживается). */
function ready(): { ac: AudioContext; out: GainNode } | null {
  if (!unlocked || !ctx || !master) return null
  if (!getAppState().settings.soundEnabled) return null
  if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined)
  if (ctx.state === 'closed') return null
  return { ac: ctx, out: master }
}

/** Огибающая громкости: быстрая атака, экспоненциальное затухание. */
function envelope(g: GainNode, t: number, peak: number, attack: number, release: number) {
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(peak, t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + release)
}

function safe(play: (ac: AudioContext, out: GainNode) => void) {
  const r = ready()
  if (!r) return
  try {
    play(r.ac, r.out)
  } catch {
    // Звук — украшение: ошибка аудио никогда не должна ломать интерфейс.
  }
}

/** Едва слышный мягкий «тук» кнопки: короткий низкий синус. */
export function playPop() {
  safe((ac, out) => {
    const t = ac.currentTime
    const osc = ac.createOscillator()
    const g = ac.createGain()
    const lp = ac.createBiquadFilter()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(380, t)
    osc.frequency.exponentialRampToValueAtTime(470, t + 0.06)
    lp.type = 'lowpass'
    lp.frequency.value = 1200
    envelope(g, t, 0.09, 0.012, 0.09)
    osc.connect(lp).connect(g).connect(out)
    osc.start(t)
    osc.stop(t + 0.14)
  })
}

/** Спокойный аккорд успеха: три мягкие ноты соль-мажора вразбивку. */
export function playSuccess() {
  safe((ac, out) => {
    const t = ac.currentTime
    const notes = [392.0, 493.88, 587.33]
    notes.forEach((freq, i) => {
      const start = t + i * 0.08
      const osc = ac.createOscillator()
      const shimmer = ac.createOscillator()
      const g = ac.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      shimmer.type = 'sine'
      shimmer.frequency.value = freq * 2
      const sg = ac.createGain()
      sg.gain.value = 0.05
      envelope(g, start, 0.07, 0.03, 0.6)
      osc.connect(g)
      shimmer.connect(sg).connect(g)
      g.connect(out)
      osc.start(start)
      shimmer.start(start)
      osc.stop(start + 0.85)
      shimmer.stop(start + 0.85)
    })
  })
}

/** Физический «клик-щелчок»: короткий щелчок шума + глухой низкий «тук». */
export function playClick() {
  safe((ac, out) => {
    const t = ac.currentTime

    // Щелчок: 25 мс шума через полосовой фильтр.
    const len = Math.floor(ac.sampleRate * 0.025)
    const buffer = ac.createBuffer(1, len, ac.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3
    const noise = ac.createBufferSource()
    noise.buffer = buffer
    const bp = ac.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 1500
    bp.Q.value = 0.8
    const ng = ac.createGain()
    ng.gain.value = 0.1
    noise.connect(bp).connect(ng).connect(out)
    noise.start(t)

    // «Тук»: низкий синус, быстро падающий по высоте.
    const osc = ac.createOscillator()
    const g = ac.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(150, t)
    osc.frequency.exponentialRampToValueAtTime(80, t + 0.09)
    envelope(g, t, 0.14, 0.006, 0.1)
    osc.connect(g).connect(out)
    osc.start(t)
    osc.stop(t + 0.14)
  })
}

/** «Знаю!»: две светлые ноты вверх — маленькая победа. */
export function playKnow() {
  safe((ac, out) => {
    const t = ac.currentTime
    ;[523.25, 659.25].forEach((freq, i) => {
      const start = t + i * 0.09
      const osc = ac.createOscillator()
      const g = ac.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      envelope(g, start, 0.07, 0.02, 0.2)
      osc.connect(g).connect(out)
      osc.start(start)
      osc.stop(start + 0.26)
    })
  })
}

/** «Повторить»: мягкий короткий спуск вниз — без «ошибочного» резкого звука. */
export function playRetry() {
  safe((ac, out) => {
    const t = ac.currentTime
    const osc = ac.createOscillator()
    const g = ac.createGain()
    const lp = ac.createBiquadFilter()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(330, t)
    osc.frequency.exponentialRampToValueAtTime(240, t + 0.18)
    lp.type = 'lowpass'
    lp.frequency.value = 900
    envelope(g, t, 0.08, 0.02, 0.2)
    osc.connect(lp).connect(g).connect(out)
    osc.start(t)
    osc.stop(t + 0.26)
  })
}

/** Мягкий «шорох» переворота карточки. */
export function playFlip() {
  safe((ac, out) => {
    const t = ac.currentTime
    const len = Math.floor(ac.sampleRate * 0.12)
    const buffer = ac.createBuffer(1, len, ac.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.sin((Math.PI * i) / len) ** 2
    const src = ac.createBufferSource()
    src.buffer = buffer
    const bp = ac.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(600, t)
    bp.frequency.exponentialRampToValueAtTime(1300, t + 0.12)
    bp.Q.value = 0.7
    const g = ac.createGain()
    g.gain.value = 0.08
    src.connect(bp).connect(g).connect(out)
    src.start(t)
  })
}
