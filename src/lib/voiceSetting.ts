/**
 * The persisted pronunciation voice preference (localStorage only, same
 * pattern as the "Sons" setting in sfxSetting.ts). The live value lives in the
 * Zustand store (`voice`), which playKana() reads.
 */

export type Voice = 'male' | 'female'

export const VOICE_STORAGE_KEY = 'tango-voice'

/** Read the persisted preference (default: male). Safe during module init. */
export function getPersistedVoice(): Voice {
  try {
    return localStorage.getItem(VOICE_STORAGE_KEY) === 'female' ? 'female' : 'male'
  } catch {
    return 'male'
  }
}

export function writePersistedVoice(value: Voice): void {
  try {
    localStorage.setItem(VOICE_STORAGE_KEY, value)
  } catch {
    // localStorage unavailable — the in-memory store value still applies
  }
}
