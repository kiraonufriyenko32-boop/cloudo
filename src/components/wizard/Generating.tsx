import { ENGINE_NAME, type Engine } from '../../lib/ai'
import { L } from '../../lib/i18n'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, Cloud, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { BuildStage, CourseBuildResult } from '../../lib/courseFactory'
import { spring } from '../../lib/motion'

const stagesBase = () => [
  L('Анализируем тему и цель…', 'Аналізуємо тему і мету…'),
  L('Разбиваем материал на лёгкие подтемы…', 'Розбиваємо матеріал на легкі підтеми…'),
  L('Готовим интерактивную доску и карточки…', 'Готуємо інтерактивну дошку і картки…'),
]
const STAGE_COUNT = 3
const STEP_MS = 600

/** Если Gemini думает дольше — показываем спокойную подсказку */
const SLOW_HINT_MS = 3500

interface GeneratingProps {
  title: string
  /** Сборка курса (Gemini или шаблон) — уже запущена */
  task: Promise<CourseBuildResult>
  /** Есть ключ: значит, ждём Gemini */
  /** Какая модель собирает курс (null — демо-режим) */
  usesAI: Engine | null
  /** Gemini сначала изучает видео, фото и ссылки — первая галочка ждёт конца этого этапа */
  readsMaterials?: boolean
  /** Текущий этап сборки */
  stage?: BuildStage
  onDone: (result: CourseBuildResult) => void
}

/**
 * Экран сборки плана. Первые две галочки загораются каждые 0,6 с,
 * третья — когда курс действительно готов (Gemini ответил или сработал шаблон).
 */
export function Generating({ title, task, usesAI, readsMaterials = false, stage, onDone }: GeneratingProps) {
  const name = usesAI ? ENGINE_NAME[usesAI] : ''
  const STAGES = readsMaterials ? [L('Изучаем твои материалы…', 'Вивчаємо твої матеріали…'), ...stagesBase().slice(1)] : stagesBase()
  const [done, setDone] = useState(0)
  const [slow, setSlow] = useState(false)
  const onDoneRef = useRef(onDone)
  useEffect(() => {
    onDoneRef.current = onDone
  }, [onDone])

  useEffect(() => {
    let alive = true
    const timers: number[] = []
    const started = Date.now()
    if (!readsMaterials) {
      timers.push(window.setTimeout(() => setDone(1), STEP_MS))
      timers.push(window.setTimeout(() => setDone(2), STEP_MS * 2))
    }
    timers.push(window.setTimeout(() => alive && setSlow(true), SLOW_HINT_MS))

    void task.then((result) => {
      if (!alive) return
      // Третья галочка — не раньше, чем через 1,8 с от старта, чтобы ритм не ломался.
      const wait = Math.max(0, STEP_MS * STAGE_COUNT - (Date.now() - started))
      timers.push(
        window.setTimeout(() => {
          setDone(3)
          setSlow(false)
          // Небольшая пауза после последней галочки, чтобы глаз успел её увидеть.
          timers.push(window.setTimeout(() => alive && onDoneRef.current(result), 650))
        }, wait),
      )
    })
    return () => {
      alive = false
      timers.forEach(clearTimeout)
    }
  }, [task, readsMaterials])

  // Материалы изучены → первая галочка, через паузу вторая.
  useEffect(() => {
    if (!readsMaterials || stage !== 'course') return
    setDone((d) => Math.max(d, 1))
    const t = window.setTimeout(() => setDone((d) => Math.max(d, 2)), STEP_MS)
    return () => clearTimeout(t)
  }, [readsMaterials, stage])

  return (
    <div className="flex h-full flex-col items-center justify-center px-6 pb-10 text-center">
      <div className="relative mb-8 grid h-28 w-28 place-items-center">
        <motion.span
          className="absolute inset-0 rounded-full bg-cloud-soft"
          animate={{ scale: [1, 1.12, 1], opacity: [0.9, 0.5, 0.9] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
        />
        <motion.span
          className="relative grid h-16 w-16 place-items-center rounded-3xl bg-white shadow-soft"
          animate={{ y: [0, -6, 0] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
        >
          <Cloud className="h-8 w-8 text-cloud-accent" strokeWidth={2.4} fill="currentColor" />
        </motion.span>
      </div>

      <h2 className="text-[26px] font-extrabold leading-tight tracking-tight text-ink">{L('Собираем маршрут', 'Збираємо маршрут')}</h2>
      <p className="mt-1 max-w-[32ch] truncate text-[15px] font-bold text-cloud-deep">{title}</p>

      <ul className="mt-8 w-full max-w-sm space-y-3 text-left" aria-live="polite">
        {STAGES.map((label, i) => {
          const isDone = i < done
          const isCurrent = i === done
          return (
            <motion.li
              key={label}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: isDone || isCurrent ? 1 : 0.45, y: 0 }}
              transition={{ ...spring.soft, delay: i * 0.08 }}
              className="flex items-center gap-3 rounded-2xl bg-cloud-mist px-4 py-3.5"
            >
              <span className="relative grid h-7 w-7 shrink-0 place-items-center">
                <span className="absolute inset-0 rounded-full border-2 border-cloud-soft" />
                {isCurrent && (
                  <motion.span
                    className="absolute inset-0 rounded-full border-2 border-transparent border-t-cloud-accent"
                    animate={{ rotate: 360 }}
                    transition={{ duration: 0.8, repeat: Infinity, ease: 'linear' }}
                  />
                )}
                <motion.span
                  className="absolute inset-0 grid place-items-center rounded-full bg-cloud-accent"
                  initial={false}
                  animate={{ scale: isDone ? 1 : 0 }}
                  transition={spring.bouncy}
                >
                  <Check className="h-4 w-4 text-white" strokeWidth={3.5} />
                </motion.span>
              </span>
              <span className={`text-[15px] font-bold ${isDone ? 'text-ink' : 'text-ink-muted'}`}>{label}</span>
            </motion.li>
          )
        })}
      </ul>

      <div className="mt-6 min-h-[44px]" aria-live="polite">
        <AnimatePresence>
          {slow && usesAI && (
            <motion.p
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mx-auto flex max-w-sm items-start justify-center gap-2 text-[14px] font-semibold text-ink-muted"
            >
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-cloud-accent" strokeWidth={2.4} />
              {readsMaterials && stage !== 'course'
                ? L(`${name} изучает твои материалы — с большими файлами это может занять пару минут.`, `${name} вивчає твої матеріали — з великими файлами це може зайняти кілька хвилин.`)
                : L(`${name} пишет план и первые уроки — обычно до минуты. Остальные допишутся, пока ты учишься.`, `${name} пише план і перші уроки — зазвичай до хвилини. Решта допишеться, поки ти вчишся.`)}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
