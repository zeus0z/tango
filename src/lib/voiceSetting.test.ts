import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { getPersistedVoice, writePersistedVoice, VOICE_STORAGE_KEY } from './voiceSetting'

describe('voice setting', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => vi.restoreAllMocks())

  it('defaults to male', () => {
    expect(getPersistedVoice()).toBe('male')
  })

  it('round-trips both values', () => {
    writePersistedVoice('female')
    expect(localStorage.getItem(VOICE_STORAGE_KEY)).toBe('female')
    expect(getPersistedVoice()).toBe('female')
    writePersistedVoice('male')
    expect(getPersistedVoice()).toBe('male')
  })

  it('treats unknown values as male', () => {
    localStorage.setItem(VOICE_STORAGE_KEY, 'robot')
    expect(getPersistedVoice()).toBe('male')
  })

  it('is safe when localStorage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied')
    })
    expect(getPersistedVoice()).toBe('male')
    expect(() => writePersistedVoice('female')).not.toThrow()
  })
})
