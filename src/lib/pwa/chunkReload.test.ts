import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  isChunkLoadError,
  shouldReloadForChunkError,
  CHUNK_RELOAD_COOLDOWN_MS,
  CHUNK_RELOAD_KEY,
  reloadOnChunkError,
} from './chunkReload'

import { setLessonInProgress, trackPending } from './lessonState'

beforeEach(() => sessionStorage.clear())

describe('isChunkLoadError', () => {
  it.each([
    'Failed to fetch dynamically imported module: https://x/SessionPage-abc.js',
    'Importing a module script failed.',
    'error loading dynamically imported module',
  ])('matches %s', (msg) => {
    expect(isChunkLoadError(new TypeError(msg))).toBe(true)
  })

  it('ignores unrelated errors', () => {
    expect(isChunkLoadError(new Error('boom'))).toBe(false)
    expect(isChunkLoadError(undefined)).toBe(false)
  })
})

describe('shouldReloadForChunkError (loop guard)', () => {
  it('allows the first reload and blocks a second within the cooldown', () => {
    expect(shouldReloadForChunkError(100_000)).toBe(true)
    expect(shouldReloadForChunkError(100_000 + CHUNK_RELOAD_COOLDOWN_MS - 1)).toBe(false)
  })

  it('allows another reload after the cooldown', () => {
    expect(shouldReloadForChunkError(100_000)).toBe(true)
    expect(shouldReloadForChunkError(100_000 + CHUNK_RELOAD_COOLDOWN_MS)).toBe(true)
  })
})

describe('reloadOnChunkError', () => {
  const reload = vi.fn()
  const original = window.location

  beforeEach(() => {
    reload.mockClear()
    setLessonInProgress(false)
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...original, reload },
    })
  })
  afterEach(() => {
    Object.defineProperty(window, 'location', { configurable: true, value: original })
  })

  const chunkErr = new TypeError('Failed to fetch dynamically imported module: x.js')
  const flush = () => new Promise((r) => setTimeout(r, 0))

  it('reloads once for a chunk error, then blocks within the cooldown', async () => {
    expect(reloadOnChunkError(chunkErr)).toBe(true)
    await flush()
    expect(reload).toHaveBeenCalledTimes(1)
    expect(reloadOnChunkError(chunkErr)).toBe(false)
    await flush()
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('does not reload for other errors', async () => {
    expect(reloadOnChunkError(new Error('boom'))).toBe(false)
    await flush()
    expect(reload).not.toHaveBeenCalled()
  })

  it('does not reload while a lesson is in progress', async () => {
    setLessonInProgress(true)
    expect(reloadOnChunkError(chunkErr)).toBe(false)
    await flush()
    expect(reload).not.toHaveBeenCalled()
    expect(sessionStorage.getItem(CHUNK_RELOAD_KEY)).toBeNull()
  })

  it('does not reload while tracked work is pending', async () => {
    let resolve!: () => void
    const p = trackPending(new Promise<void>((r) => (resolve = r)))
    expect(reloadOnChunkError(chunkErr)).toBe(false)
    await flush()
    expect(reload).not.toHaveBeenCalled()
    expect(sessionStorage.getItem(CHUNK_RELOAD_KEY)).toBeNull()
    resolve()
    await p
  })

  it('activates a waiting service worker before reloading', async () => {
    const listeners: Record<string, () => void> = {}
    const waiting = { postMessage: vi.fn(() => queueMicrotask(() => listeners.controllerchange?.())) }
    const registration = { update: vi.fn().mockResolvedValue(undefined), waiting }
    const sw = {
      getRegistration: vi.fn().mockResolvedValue(registration),
      addEventListener: (type: string, l: () => void) => (listeners[type] = l),
    }
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: sw })
    try {
      expect(reloadOnChunkError(chunkErr)).toBe(true)
      await flush()
      expect(registration.update).toHaveBeenCalled()
      expect(waiting.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
      expect(reload).toHaveBeenCalledTimes(1)
    } finally {
      delete (navigator as unknown as Record<string, unknown>).serviceWorker
    }
  })
})
