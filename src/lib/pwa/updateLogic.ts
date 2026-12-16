/** Pure decision logic for the PWA updater (no virtual module, unit-testable). */

export const UPDATE_CHECK_INTERVAL_MS = 30 * 60 * 1000

/**
 * Returns `request()`: call when an update is ready. Applies now if safe,
 * otherwise as soon as the lesson flag clears (once, after a macrotask so the
 * exit guard's beforeunload handler has been removed).
 */
export function createUpdateScheduler(
  apply: () => void,
  inProgress: () => boolean,
  subscribe: (l: () => void) => () => void,
): () => void {
  let pending = false
  let unsubscribe: (() => void) | undefined

  const flush = () => {
    if (!pending || inProgress()) return
    pending = false
    unsubscribe?.()
    unsubscribe = undefined
    apply()
  }

  return () => {
    pending = true
    if (!inProgress()) {
      flush()
      return
    }
    unsubscribe ??= subscribe(() => {
      // Defer so React effect cleanups (removing beforeunload) finish first.
      setTimeout(flush, 0)
    })
  }
}

/** Wire proactive update checks (visibility + interval). Returns a cleanup. */
export function setupUpdateChecks(
  registration: ServiceWorkerRegistration | undefined,
  intervalMs: number = UPDATE_CHECK_INTERVAL_MS,
): () => void {
  if (!registration) return () => {}
  const check = () => {
    if (!navigator.onLine) return
    void registration.update().catch(() => {})
  }
  const onVisible = () => {
    if (document.visibilityState === 'visible') check()
  }
  document.addEventListener('visibilitychange', onVisible)
  const id = setInterval(check, intervalMs)
  return () => {
    document.removeEventListener('visibilitychange', onVisible)
    clearInterval(id)
  }
}

