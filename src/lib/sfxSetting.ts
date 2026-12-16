/**
 * The persisted "Sons" preference (localStorage only, same pattern as the theme
 * and font pickers). The live value lives in the Zustand store (`sfxEnabled`),
 * which is the single source of truth read by the synthesizer in sfx.ts.
 */

export const SFX_STORAGE_KEY = 'tango-sfx'

/** Read the persisted preference (default: on). Safe during module init. */
export function getPersistedSfxEnabled(): boolean {
  try {
    return localStorage.getItem(SFX_STORAGE_KEY) !== 'off'
  } catch {
    return true
  }
}

export function writePersistedSfxEnabled(value: boolean): void {
  try {
    localStorage.setItem(SFX_STORAGE_KEY, value ? 'on' : 'off')
  } catch {
    // localStorage unavailable — the in-memory store value still applies
  }
}
