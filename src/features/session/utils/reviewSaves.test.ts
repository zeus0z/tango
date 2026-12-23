import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('./persistReview', () => ({ fetchCardProgress: vi.fn(), persistReview: vi.fn() }))

import { saveReview, waitForReviewSaves, WAIT_TIMEOUT_MS } from './reviewSaves'
import { fetchCardProgress, persistReview } from './persistReview'
import { isLessonInProgress } from '@/lib/pwa/lessonState'

const fetchMock = vi.mocked(fetchCardProgress)
const persistMock = vi.mocked(persistReview)
const flush = () => new Promise((r) => setTimeout(r, 0))

/** Each persist call stays pending until released. */
function holdPersists() {
  const release: (() => void)[] = []
  persistMock.mockImplementation(() => new Promise<void>((resolve) => release.push(resolve)))
  return release
}

beforeEach(() => {
  fetchMock.mockReset().mockResolvedValue(null)
  persistMock.mockReset().mockResolvedValue(undefined)
})
afterEach(() => vi.useRealTimers())

describe('saveReview', () => {
  it('serialises saves of one card, so the second reads what the first wrote', async () => {
    const release = holdPersists()
    const first = saveReview('u', 'c1', 'Again')
    const second = saveReview('u', 'c1', 'Good')
    await flush()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(persistMock).toHaveBeenCalledTimes(1)
    expect(isLessonInProgress()).toBe(true)

    release[0]()
    await flush()
    expect(fetchMock).toHaveBeenCalledTimes(2)
    release[1]()
    await Promise.all([first, second])
    expect(persistMock.mock.calls.map((c) => c[2])).toEqual(['Again', 'Good'])
    await flush()
    expect(isLessonInProgress()).toBe(false)
  })

  it('does not serialise different cards', async () => {
    const release = holdPersists()
    const saves = [saveReview('u', 'c1', 'Good'), saveReview('u', 'c2', 'Good')]
    await flush()
    expect(persistMock).toHaveBeenCalledTimes(2)
    release.forEach((r) => r())
    await Promise.all(saves)
  })

  it('rejects a failed save without blocking the next one', async () => {
    persistMock.mockRejectedValueOnce(new Error('offline'))
    const first = saveReview('u', 'c1', 'Again')
    const second = saveReview('u', 'c1', 'Good')
    await expect(first).rejects.toThrow('offline')
    await expect(second).resolves.toBeUndefined()
    expect(persistMock).toHaveBeenCalledTimes(2)
  })
})

describe('a save that never settles', () => {
  it('holds the next save of the card only for the timeout, each in turn', async () => {
    vi.useFakeTimers()
    const release = holdPersists()
    const saves = [saveReview('u', 'hung', 'Again'), saveReview('u', 'hung', 'Good'), saveReview('u', 'hung', 'Good')]

    await vi.advanceTimersByTimeAsync(WAIT_TIMEOUT_MS - 1)
    expect(persistMock).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(persistMock).toHaveBeenCalledTimes(2)

    // The third one waits its own full timeout for the second, which is running.
    await vi.advanceTimersByTimeAsync(WAIT_TIMEOUT_MS - 1)
    expect(persistMock).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(1)
    expect(persistMock).toHaveBeenCalledTimes(3)

    release.forEach((r) => r())
    await Promise.all(saves)
  })

  it('leaves no timer behind when the previous save settles', async () => {
    vi.useFakeTimers()
    const saves = [saveReview('u', 'quick', 'Again'), saveReview('u', 'quick', 'Good')]
    await vi.advanceTimersByTimeAsync(0)
    await Promise.all(saves)
    // Only trackPending's own timers are set, and it clears them on settle.
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('waitForReviewSaves', () => {
  it('resolves once pending saves settle, failed ones included', async () => {
    const release = holdPersists()
    fetchMock.mockRejectedValueOnce(new Error('offline'))
    saveReview('u', 'c1', 'Good').catch(() => undefined)
    saveReview('u', 'c2', 'Good')
    let waited = false
    const waiting = waitForReviewSaves().then(() => (waited = true))
    await flush()
    expect(waited).toBe(false)
    release[0]()
    await waiting
    expect(waited).toBe(true)
  })

  it('gives up after the timeout', async () => {
    vi.useFakeTimers()
    const release = holdPersists()
    const save = saveReview('u', 'c3', 'Good')
    let waited = false
    const waiting = waitForReviewSaves().then(() => (waited = true))
    await vi.advanceTimersByTimeAsync(WAIT_TIMEOUT_MS - 1)
    expect(waited).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    await waiting
    expect(waited).toBe(true)
    release[0]()
    await save
  })
})
