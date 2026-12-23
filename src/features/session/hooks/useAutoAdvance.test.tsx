import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useAutoAdvance, AUTO_ADVANCE_DELAY_MS } from './useAutoAdvance'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('useAutoAdvance', () => {
  it('waits longer than the longest answer clip, so the next card never cuts it off', () => {
    // Kana clips are all under 850 ms and start at the tap, before this timer.
    expect(AUTO_ADVANCE_DELAY_MS).toBeGreaterThanOrEqual(850)
  })

  it('fires once after the delay when active', () => {
    const onAdvance = vi.fn()
    renderHook(() => useAutoAdvance(true, onAdvance))
    vi.advanceTimersByTime(AUTO_ADVANCE_DELAY_MS - 1)
    expect(onAdvance).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(onAdvance).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(5000)
    expect(onAdvance).toHaveBeenCalledTimes(1)
  })

  it('does nothing when inactive (wrong answer)', () => {
    const onAdvance = vi.fn()
    renderHook(() => useAutoAdvance(false, onAdvance))
    vi.advanceTimersByTime(AUTO_ADVANCE_DELAY_MS * 3)
    expect(onAdvance).not.toHaveBeenCalled()
  })

  it('clears the timer on unmount', () => {
    const onAdvance = vi.fn()
    const { unmount } = renderHook(() => useAutoAdvance(true, onAdvance))
    unmount()
    vi.advanceTimersByTime(AUTO_ADVANCE_DELAY_MS * 3)
    expect(onAdvance).not.toHaveBeenCalled()
  })

  it('clears the timer when it becomes inactive (card changed / manual Next)', () => {
    const onAdvance = vi.fn()
    const { rerender } = renderHook(({ active }) => useAutoAdvance(active, onAdvance), {
      initialProps: { active: true },
    })
    vi.advanceTimersByTime(AUTO_ADVANCE_DELAY_MS - 100)
    rerender({ active: false })
    vi.advanceTimersByTime(AUTO_ADVANCE_DELAY_MS * 3)
    expect(onAdvance).not.toHaveBeenCalled()
  })

  it('calls the latest callback', () => {
    const first = vi.fn()
    const second = vi.fn()
    const { rerender } = renderHook(({ cb }) => useAutoAdvance(true, cb), {
      initialProps: { cb: first },
    })
    rerender({ cb: second })
    vi.advanceTimersByTime(AUTO_ADVANCE_DELAY_MS)
    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledTimes(1)
  })
})
