import { useAppStore } from './store'
import { writePersistedVoice, type Voice } from './voiceSetting'

export { VOICE_STORAGE_KEY, getPersistedVoice, type Voice } from './voiceSetting'

/** Persist the voice and apply it immediately (the store is the single source of truth). */
export function persistVoice(value: Voice): void {
  writePersistedVoice(value)
  useAppStore.getState().setVoice(value)
}
