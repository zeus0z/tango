import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { useLessonInProgressFlag } from './useLessonInProgressFlag'
import { useLessonExitGuard } from './useLessonExitGuard'
import {
  isLessonInProgress,
  setLessonInProgress,
  subscribeLessonInProgress,
} from '@/lib/pwa/lessonState'

beforeEach(() => setLessonInProgress(false))

function Plain() {
  useLessonInProgressFlag()
  return null
}

function Guarded({ active }: { active: boolean }) {
  useLessonExitGuard(active)
  useLessonInProgressFlag()
  return null
}

describe('useLessonInProgressFlag', () => {
  it('is true while mounted and false after unmount', () => {
    const { unmount } = render(<Plain />)
    expect(isLessonInProgress()).toBe(true)
    unmount()
    expect(isLessonInProgress()).toBe(false)
  })

  it('stays true even when the exit guard is inactive (summary screen)', () => {
    const router = createMemoryRouter([{ path: '/', element: <Guarded active={false} /> }])
    render(<RouterProvider router={router} />)
    expect(isLessonInProgress()).toBe(true)
  })

  it('removes the guard beforeunload listener before the flag clears', () => {
    const added: EventListenerOrEventListenerObject[] = []
    const removed: EventListenerOrEventListenerObject[] = []
    const add = vi.spyOn(window, 'addEventListener').mockImplementation((type, l) => {
      if (type === 'beforeunload') added.push(l as EventListenerOrEventListenerObject)
    })
    const remove = vi.spyOn(window, 'removeEventListener').mockImplementation((type, l) => {
      if (type === 'beforeunload') removed.push(l as EventListenerOrEventListenerObject)
    })

    const router = createMemoryRouter([{ path: '/', element: <Guarded active /> }])
    const { unmount } = render(<RouterProvider router={router} />)
    expect(added).toHaveLength(1)

    let listenerGoneWhenFlagCleared: boolean | undefined
    const off = subscribeLessonInProgress(() => {
      if (!isLessonInProgress()) listenerGoneWhenFlagCleared = removed.includes(added[0])
    })
    unmount()
    off()
    add.mockRestore()
    remove.mockRestore()
    expect(listenerGoneWhenFlagCleared).toBe(true)
  })
})
