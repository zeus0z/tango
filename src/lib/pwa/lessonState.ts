/**
 * Module-level "do not reload the app now" state, read by the PWA updater and
 * the stale-chunk reload:
 *  - a flag held while a lesson view is mounted (see useLessonInProgressFlag);
 *  - a counter of pending operations (e.g. discarding lesson logs) that must
 *    finish before a reload.
 */

let flag = false
let pending = 0
const listeners = new Set<() => void>()

function notify(): void {
  listeners.forEach((l) => l())
}

export function setLessonInProgress(value: boolean): void {
  if (flag === value) return
  flag = value
  notify()
}

/** True while the lesson flag is set OR tracked work is still pending. */
export function isLessonInProgress(): boolean {
  return flag || pending > 0
}

/** A hung request must not block updates forever. */
export const PENDING_TIMEOUT_MS = 10_000

/**
 * Keep `isLessonInProgress()` true until `promise` settles or PENDING_TIMEOUT_MS passes
 * (whichever is first). Returns the same promise, unchanged.
 */
export function trackPending<T>(promise: Promise<T>): Promise<T> {
  pending++
  let released = false
  const done = () => {
    if (released) return
    released = true
    clearTimeout(timer)
    pending--
    if (pending === 0) notify()
  }
  const timer = setTimeout(done, PENDING_TIMEOUT_MS)
  promise.then(done, done)
  return promise
}

/** Subscribe to state changes; returns an unsubscribe function. */
export function subscribeLessonInProgress(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
