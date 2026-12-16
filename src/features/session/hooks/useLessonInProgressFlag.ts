/**
 * Holds the global "lesson in progress" flag for the whole lifetime of the lesson
 * view (first card through the summary screen), so a PWA update never reloads
 * mid-lesson or right after finishing. Cleared on unmount.
 *
 * Call it AFTER useLessonExitGuard: effect cleanups run in declaration order on
 * unmount, so the guard's `beforeunload` handler is removed before the flag clears
 * (the updater additionally defers its reload by one macrotask).
 */

import { useEffect } from 'react'
import { setLessonInProgress } from '@/lib/pwa/lessonState'

export function useLessonInProgressFlag(): void {
  useEffect(() => {
    setLessonInProgress(true)
    return () => setLessonInProgress(false)
  }, [])
}
