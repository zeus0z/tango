import { describe, it, expect, vi, afterEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

vi.mock('../utils/buildSession', () => ({ buildReviewAllQueue: vi.fn().mockResolvedValue([]) }))
vi.mock('../utils/persistReview', () => ({ fetchCardProgress: vi.fn(), persistReview: vi.fn() }))

import { useSessionQueueQuery } from './useSessionQueue'
import { buildReviewAllQueue } from '../utils/buildSession'
import { persistReview } from '../utils/persistReview'
import { saveReview } from '../utils/reviewSaves'

const build = vi.mocked(buildReviewAllQueue)
const flush = () => act(() => new Promise<void>((r) => setTimeout(r, 0)))

afterEach(() => focusManager.setFocused(undefined))

describe('useSessionQueueQuery (review all)', () => {
  it('waits for pending saves, rebuilds on each visit and ignores window focus', async () => {
    let release = () => {}
    vi.mocked(persistReview).mockImplementation(() => new Promise<void>((resolve) => (release = resolve)))
    const save = saveReview('u1', 'c1', 'Good')

    const client = new QueryClient()
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    )
    const visit = () => renderHook(() => useSessionQueueQuery({ userId: 'u1', mode: 'review-all' }), { wrapper })

    const first = visit()
    await flush()
    expect(build).not.toHaveBeenCalled()

    release()
    await save
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true))
    expect(build).toHaveBeenCalledTimes(1)

    act(() => {
      focusManager.setFocused(false)
      focusManager.setFocused(true)
    })
    await flush()
    expect(build).toHaveBeenCalledTimes(1)

    first.unmount()
    await flush() // gcTime 0: the snapshot is dropped on the next tick
    const second = visit()
    expect(second.result.current.data).toBeUndefined()
    await waitFor(() => expect(second.result.current.isSuccess).toBe(true))
    expect(build).toHaveBeenCalledTimes(2)
  })
})
