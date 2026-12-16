/**
 * Safety net for stale lazy chunks after a deploy: reload once, never in a loop,
 * and never while a lesson is in progress (or work is pending).
 */

import { isLessonInProgress } from './lessonState'

export const CHUNK_RELOAD_KEY = 'tango:chunk-reload-at'
export const CHUNK_RELOAD_COOLDOWN_MS = 10_000
export const SW_UPDATE_TIMEOUT_MS = 1500

const CHUNK_ERROR_PATTERNS = [
  'Failed to fetch dynamically imported module',
  'Importing a module script failed',
  'error loading dynamically imported module',
]

export function isChunkLoadError(error: unknown): boolean {
  const message =
    typeof error === 'string' ? error : error instanceof Error ? error.message : ''
  return CHUNK_ERROR_PATTERNS.some((p) => message.includes(p))
}

/**
 * True when a reload is allowed now (none within the cooldown window); records the attempt.
 * Returns false when sessionStorage is unavailable, because the loop guard cannot work then.
 */
export function shouldReloadForChunkError(now: number = Date.now()): boolean {
  try {
    const last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY))
    if (last && now - last < CHUNK_RELOAD_COOLDOWN_MS) return false
    sessionStorage.setItem(CHUNK_RELOAD_KEY, String(now))
  } catch {
    return false
  }
  return true
}

/**
 * Best-effort: fetch the newest SW and, if it is waiting (prompt mode), activate it and
 * wait for it to take control, so the reload lands on the new build. Capped at ~1.5 s.
 */
async function activateNewServiceWorkerBriefly(): Promise<void> {
  if (!('serviceWorker' in navigator)) return
  const container = navigator.serviceWorker
  const work = (async () => {
    const registration = await container.getRegistration()
    await registration?.update()
    const waiting = registration?.waiting
    if (!waiting) return
    const taken = new Promise<void>((resolve) =>
      container.addEventListener('controllerchange', () => resolve(), { once: true }),
    )
    waiting.postMessage({ type: 'SKIP_WAITING' })
    await taken
  })().catch(() => {})
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, SW_UPDATE_TIMEOUT_MS)
  })
  await Promise.race([work, timeout])
  clearTimeout(timer)
}

function reloadSoon(): void {
  void activateNewServiceWorkerBriefly().then(() => window.location.reload())
}

/**
 * Reload once for a chunk error. Returns true if a reload was triggered; false when
 * it is not a chunk error, a lesson is in progress, or the loop guard blocks it.
 */
export function reloadOnChunkError(error: unknown): boolean {
  if (!isChunkLoadError(error)) return false
  if (isLessonInProgress()) return false
  if (!shouldReloadForChunkError()) return false
  reloadSoon()
  return true
}

/** Vite fires `vite:preloadError` when a preload of a hashed chunk fails. */
export function installChunkReloadHandler(): void {
  window.addEventListener('vite:preloadError', (event) => {
    // Any preload failure is a stale-chunk error. When a lesson is in progress or the
    // cooldown is active, skip: the error surfaces to the route error page.
    if (isLessonInProgress() || !shouldReloadForChunkError()) return
    event.preventDefault()
    reloadSoon()
  })
}
