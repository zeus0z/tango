import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

import { createUpdateScheduler, setupUpdateChecks } from './updateLogic'
import {
  setLessonInProgress,
  isLessonInProgress,
  trackPending,
  subscribeLessonInProgress,
} from './lessonState'

beforeEach(() => {
  vi.useFakeTimers()
  setLessonInProgress(false)
})
afterEach(() => vi.useRealTimers())

function scheduler() {
  const apply = vi.fn()
  const request = createUpdateScheduler(apply, isLessonInProgress, subscribeLessonInProgress)
  return { apply, request }
}

describe('createUpdateScheduler', () => {
  it('applies immediately when no lesson is in progress', () => {
    const { apply, request } = scheduler()
    request()
    expect(apply).toHaveBeenCalledTimes(1)
  })

  it('defers while a lesson is in progress and applies once when it ends', () => {
    const { apply, request } = scheduler()
    setLessonInProgress(true)
    request()
    expect(apply).not.toHaveBeenCalled()
    setLessonInProgress(false)
    expect(apply).not.toHaveBeenCalled() // deferred one macrotask
    vi.runAllTimers()
    expect(apply).toHaveBeenCalledTimes(1)
    setLessonInProgress(true)
    setLessonInProgress(false)
    vi.runAllTimers()
    expect(apply).toHaveBeenCalledTimes(1)
  })

  it('does not apply if the lesson restarts before the deferred flush', () => {
    const { apply, request } = scheduler()
    setLessonInProgress(true)
    request()
    setLessonInProgress(false)
    setLessonInProgress(true)
    vi.runAllTimers()
    expect(apply).not.toHaveBeenCalled()
  })
})

describe('setupUpdateChecks', () => {
  it('handles an undefined registration', () => {
    expect(() => setupUpdateChecks(undefined)()).not.toThrow()
  })

  it('updates on interval and visibility, but not offline', () => {
    const update = vi.fn().mockResolvedValue(undefined)
    const cleanup = setupUpdateChecks({ update } as unknown as ServiceWorkerRegistration, 1000)
    vi.advanceTimersByTime(1000)
    expect(update).toHaveBeenCalledTimes(1)

    document.dispatchEvent(new Event('visibilitychange'))
    expect(update).toHaveBeenCalledTimes(2)

    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    vi.advanceTimersByTime(1000)
    expect(update).toHaveBeenCalledTimes(2)
    online.mockRestore()

    cleanup()
    vi.advanceTimersByTime(5000)
    expect(update).toHaveBeenCalledTimes(2)
  })
})

describe('createUpdateScheduler with pending work and repeated requests', () => {
  it('defers while a tracked promise is pending and applies after it settles', async () => {
    vi.useRealTimers()
    const { apply, request } = scheduler()
    let resolve!: () => void
    void trackPending(new Promise<void>((r) => (resolve = r)))
    request()
    expect(apply).not.toHaveBeenCalled()
    resolve()
    await new Promise((r) => setTimeout(r, 10))
    expect(apply).toHaveBeenCalledTimes(1)
  })

  it('does not stack subscriptions or apply twice on repeated requests', () => {
    const apply = vi.fn()
    const subscribe = vi.fn(subscribeLessonInProgress)
    const request = createUpdateScheduler(apply, isLessonInProgress, subscribe)
    setLessonInProgress(true)
    request()
    request()
    request()
    expect(subscribe).toHaveBeenCalledTimes(1)
    setLessonInProgress(false)
    vi.runAllTimers()
    expect(apply).toHaveBeenCalledTimes(1)
  })
})
