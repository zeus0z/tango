/**
 * useTimeline — schedule a handful of timed callbacks and cancel them all at once.
 *
 * Used by the session-end celebrations: `at(ms, fn)` queues a step, `clear()`
 * drops every pending step (tap-to-skip) and runs automatically on unmount.
 */

import { useCallback, useEffect, useRef } from 'react'

export function useTimeline() {
  const timers = useRef<number[]>([])

  const clear = useCallback(() => {
    timers.current.forEach((id) => window.clearTimeout(id))
    timers.current = []
  }, [])

  const at = useCallback((ms: number, fn: () => void) => {
    timers.current.push(window.setTimeout(fn, ms))
  }, [])

  useEffect(() => clear, [clear])

  return { at, clear }
}
