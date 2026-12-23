/**
 * The persisted "Modo fácil" preference (localStorage only, same pattern as
 * voiceSetting.ts). Off = hard mode (flip cards), the default. The live value
 * lives in the Zustand store (`easyReview`).
 */

export const EASY_REVIEW_STORAGE_KEY = 'tango-easy-review'

/** Read the persisted preference (default: off). Safe during module init. */
export function getPersistedEasyReview(): boolean {
  try {
    return localStorage.getItem(EASY_REVIEW_STORAGE_KEY) === 'on'
  } catch {
    return false
  }
}

export function writePersistedEasyReview(value: boolean): void {
  try {
    localStorage.setItem(EASY_REVIEW_STORAGE_KEY, value ? 'on' : 'off')
  } catch {
    // localStorage unavailable — the in-memory store value still applies
  }
}
