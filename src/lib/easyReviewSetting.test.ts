import { describe, it, expect, beforeEach, vi } from 'vitest'
import { persistEasyReview, EASY_REVIEW_STORAGE_KEY, getPersistedEasyReview } from './easyReview'
import { useAppStore } from './store'

describe('easy review setting', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.restoreAllMocks()
  })

  it('is off by default (hard mode)', () => {
    expect(getPersistedEasyReview()).toBe(false)
    expect(useAppStore.getState().easyReview).toBe(false)
  })

  it('persists and applies the choice', () => {
    persistEasyReview(true)
    expect(localStorage.getItem(EASY_REVIEW_STORAGE_KEY)).toBe('on')
    expect(getPersistedEasyReview()).toBe(true)
    expect(useAppStore.getState().easyReview).toBe(true)

    persistEasyReview(false)
    expect(localStorage.getItem(EASY_REVIEW_STORAGE_KEY)).toBe('off')
    expect(getPersistedEasyReview()).toBe(false)
  })

  it('stays off, without throwing, when storage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied')
    })
    expect(getPersistedEasyReview()).toBe(false)
    expect(() => persistEasyReview(true)).not.toThrow()
    expect(useAppStore.getState().easyReview).toBe(true)
  })
})
