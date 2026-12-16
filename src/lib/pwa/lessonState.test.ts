import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  isLessonInProgress,
  setLessonInProgress,
  subscribeLessonInProgress,
  trackPending,
  PENDING_TIMEOUT_MS,
} from './lessonState'

beforeEach(() => setLessonInProgress(false))

describe('lessonState', () => {
  it('stays in progress while tracked work is pending, notifying when it drops to 0', async () => {
    const listener = vi.fn()
    const off = subscribeLessonInProgress(listener)
    let resolveA!: () => void
    let rejectB!: (e: Error) => void
    const a = trackPending(new Promise<void>((r) => (resolveA = r)))
    const b = trackPending(new Promise<void>((_, rej) => (rejectB = rej)))
    b.catch(() => {})
    expect(isLessonInProgress()).toBe(true)
    resolveA()
    await a
    expect(isLessonInProgress()).toBe(true)
    expect(listener).not.toHaveBeenCalled()
    rejectB(new Error('x'))
    await b.catch(() => {})
    await Promise.resolve()
    expect(isLessonInProgress()).toBe(false)
    expect(listener).toHaveBeenCalledTimes(1)
    off()
  })
})


describe('trackPending timeout', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('stops blocking after the timeout when the promise hangs', () => {
    const hung = new Promise<void>(() => {})
    expect(trackPending(hung)).toBe(hung)
    expect(isLessonInProgress()).toBe(true)
    vi.advanceTimersByTime(PENDING_TIMEOUT_MS)
    expect(isLessonInProgress()).toBe(false)
  })
})
