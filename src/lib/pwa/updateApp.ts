/**
 * Safe PWA auto-update: the new service worker waits (registerType 'prompt');
 * we activate + reload it immediately unless a lesson is in progress.
 * Decision logic lives in updateLogic.ts.
 */

import { registerSW } from 'virtual:pwa-register'
import { isLessonInProgress, subscribeLessonInProgress } from './lessonState'
import { createUpdateScheduler, setupUpdateChecks } from './updateLogic'

export function registerAppUpdates(): void {
  let updateSW: (reloadPage?: boolean) => Promise<void> = () => Promise.resolve()
  const request = createUpdateScheduler(
    () => void updateSW(true),
    isLessonInProgress,
    subscribeLessonInProgress,
  )
  updateSW = registerSW({
    onNeedRefresh: request,
    onRegisteredSW(_swUrl, registration) {
      setupUpdateChecks(registration)
    },
  })
}
