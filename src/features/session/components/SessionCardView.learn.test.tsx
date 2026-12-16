import { StrictMode } from 'react'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, act, fireEvent } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'

const hoisted = vi.hoisted(() => ({
  prepare: vi.fn(),
  write: vi.fn(),
  discard: vi.fn(),
  persistReview: vi.fn(),
  fetchCardProgress: vi.fn(),
}))

vi.mock('../utils/saveLesson', () => ({
  prepareLessonWrites: hoisted.prepare,
  writeLesson: hoisted.write,
  discardLessonLogs: hoisted.discard,
}))
vi.mock('../utils/persistReview', () => ({
  persistReview: hoisted.persistReview,
  fetchCardProgress: hoisted.fetchCardProgress,
}))
vi.mock('@/lib/supabase', () => ({ supabase: { from: vi.fn() } }))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock('framer-motion', async () => {
  const React = await import('react')
  const passthrough = ({ children, ...rest }: Record<string, unknown>) => {
    const domProps = Object.fromEntries(
      Object.entries(rest).filter(([k]) => ['className', 'data-testid'].includes(k)),
    )
    return React.createElement('div', domProps, children as React.ReactNode)
  }
  return { AnimatePresence: ({ children }: { children: React.ReactNode }) => children, motion: { div: passthrough } }
})
vi.mock('@/features/cards', () => {
  const Fake = ({ card, onAnswer }: { card: { id: string }; onAnswer: (c: boolean) => void }) => (
    <div>
      <button onClick={() => onAnswer(true)}>right-{card.id}</button>
      <button onClick={() => onAnswer(false)}>wrong-{card.id}</button>
    </div>
  )
  return { CardTypeA: Fake, CardTypeB: Fake }
})
vi.mock('./IntroduceCharacter', () => ({
  IntroduceCharacter: ({ card, onAdvance }: { card: { id: string }; onAdvance: () => void }) => (
    <button onClick={onAdvance}>intro-{card.id}</button>
  ),
}))

import { SessionCardView } from './SessionCardView'
import { AUTO_ADVANCE_DELAY_MS } from '../hooks/useAutoAdvance'
import { useAppStore } from '@/lib/store'
import type { Card } from '@/types'
import type { TeachingItem } from '../utils/buildSession'

const card = (id: string) => ({ id, character: id, romaji: id }) as unknown as Card
const PLAN: TeachingItem[] = [
  { kind: 'introduce', card: card('a') },
  { kind: 'drill', card: card('a'), cardType: 'A' },
  { kind: 'drill', card: card('a'), cardType: 'B' },
]

function renderLesson(strict = false, plan: TeachingItem[] = PLAN) {
  const router = createMemoryRouter(
    [
      { path: '/session', element: <SessionCardView mode="learn" teachingPlan={plan} userId="u1" /> },
      { path: '/home', element: <div>HOME-PAGE</div> },
    ],
    { initialEntries: ['/session'] },
  )
  const tree = (
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
  const utils = render(strict ? <StrictMode>{tree}</StrictMode> : tree)
  return Object.assign(router, { unmountTree: utils.unmount })
}

const flush = async () => {
  await act(async () => {
    await Promise.resolve()
  })
}
const autoAdvance = async () => {
  await act(async () => {
    vi.advanceTimersByTime(AUTO_ADVANCE_DELAY_MS)
  })
}
const click = async (name: string | RegExp) => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }))
  })
}

beforeEach(() => {
  vi.useFakeTimers()
  hoisted.prepare.mockReset().mockImplementation(async (userId: string, answers: unknown[]) => ({
    userId,
    answers: [...answers],
    logRows: [{ id: 'log-1' }],
    progressRows: [],
  }))
  hoisted.write.mockReset().mockResolvedValue(undefined)
  hoisted.discard.mockReset()
  hoisted.persistReview.mockReset()
  hoisted.fetchCardProgress.mockReset()
  useAppStore.setState({ reviewedToday: 0, learnedToday: 0 })
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const ratings = () =>
  (hoisted.prepare.mock.calls[0][1] as Array<{ rating: string }>).map((a) => a.rating)

describe('Learn lesson buffering', () => {
  it('persists nothing mid-lesson, then saves everything once on completion', async () => {
    renderLesson()
    await click('intro-a')
    await click('right-a') // drill A, correct → auto-advance
    expect(hoisted.write).not.toHaveBeenCalled()
    expect(hoisted.persistReview).not.toHaveBeenCalled()
    expect(hoisted.fetchCardProgress).not.toHaveBeenCalled()

    await act(async () => {
      vi.advanceTimersByTime(AUTO_ADVANCE_DELAY_MS)
    })
    expect(screen.getByRole('button', { name: 'right-a' })).toBeInTheDocument() // drill B now
    expect(hoisted.write).not.toHaveBeenCalled()

    await click('right-a')
    expect(hoisted.write).not.toHaveBeenCalled() // still showing feedback
    await act(async () => {
      vi.advanceTimersByTime(AUTO_ADVANCE_DELAY_MS)
    })
    await flush()

    expect(hoisted.write).toHaveBeenCalledTimes(1)
    expect(hoisted.prepare.mock.calls[0][0]).toBe('u1')
    expect(ratings()).toEqual(['Good', 'Good'])
    expect(hoisted.persistReview).not.toHaveBeenCalled()
    expect(useAppStore.getState().reviewedToday).toBe(2)
    expect(useAppStore.getState().learnedToday).toBe(1)
  })

  it('counts only the derived kana as new for an introduce-pair whose base is already known', async () => {
    const pairPlan: TeachingItem[] = [
      { kind: 'introduce-pair', card: card('base'), derivedCard: card('der'), baseKnown: true },
      { kind: 'drill', card: card('der'), cardType: 'A' },
    ]
    renderLesson(false, pairPlan)
    await click('intro-base')
    await click('right-der')
    await autoAdvance()
    await flush()
    expect(useAppStore.getState().learnedToday).toBe(1)
  })

  it('counts both kana of a normal introduce-pair as new', async () => {
    const pairPlan: TeachingItem[] = [
      { kind: 'introduce-pair', card: card('base'), derivedCard: card('der') },
      { kind: 'drill', card: card('der'), cardType: 'A' },
    ]
    renderLesson(false, pairPlan)
    await click('intro-base')
    await click('right-der')
    await autoAdvance()
    await flush()
    expect(useAppStore.getState().learnedToday).toBe(2)
  })

  it('wrong answer does not auto-advance; Next requeues it and the lesson still finishes', async () => {
    renderLesson()
    await click('intro-a')
    await click('wrong-a')
    await act(async () => {
      vi.advanceTimersByTime(AUTO_ADVANCE_DELAY_MS * 5)
    })
    expect(screen.getByRole('button', { name: /Próximo/ })).toHaveFocus() // focus moves to Next after a wrong answer
    expect(screen.getByRole('status')).toHaveTextContent('Resposta incorreta')
    await click(/Próximo/) // A requeued to the end → plan is now [intro, B, A]
    expect(hoisted.write).not.toHaveBeenCalled()
    await click('right-a') // B
    await act(async () => {
      vi.advanceTimersByTime(AUTO_ADVANCE_DELAY_MS)
    })
    expect(hoisted.write).not.toHaveBeenCalled()
    await click('right-a') // requeued A
    await act(async () => {
      vi.advanceTimersByTime(AUTO_ADVANCE_DELAY_MS)
    })
    await flush()

    expect(hoisted.write).toHaveBeenCalledTimes(1)
    expect(ratings()).toEqual(['Again', 'Good', 'Good']) // in requeue order
    expect(screen.getByText('Sessão concluída!')).toBeInTheDocument()
  })

  it('fires the final save exactly once under React.StrictMode', async () => {
    renderLesson(true)
    await click('intro-a')
    await click('right-a')
    await autoAdvance()
    await click('right-a')
    await autoAdvance()
    await flush()
    await act(async () => {
      vi.advanceTimersByTime(AUTO_ADVANCE_DELAY_MS * 3)
    })
    expect(hoisted.prepare).toHaveBeenCalledTimes(1)
    expect(hoisted.write).toHaveBeenCalledTimes(1)
  })

  it('a correct answer shows no Next button and advances exactly once on its own', async () => {
    renderLesson()
    await click('intro-a')
    await click('right-a')
    expect(screen.queryByRole('button', { name: /Próximo/ })).not.toBeInTheDocument() // no Next after a correct answer
    expect(screen.getByRole('status')).toHaveTextContent('Correto!')
    await autoAdvance() // drill B
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    await act(async () => {
      vi.advanceTimersByTime(AUTO_ADVANCE_DELAY_MS * 3)
    })
    // Timer from drill A must not have skipped drill B
    expect(screen.getByRole('button', { name: 'right-a' })).toBeInTheDocument()
    expect(hoisted.write).not.toHaveBeenCalled()
  })

  it('shows an error + retry when the final save fails, then succeeds without losing answers', async () => {
    hoisted.write.mockRejectedValueOnce(new Error('offline'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    renderLesson()
    await click('intro-a')
    await click('right-a')
    await autoAdvance()
    await click('right-a')
    await autoAdvance()
    await flush()

    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument()
    expect(screen.queryByText('Sessão concluída!')).not.toBeInTheDocument()
    expect(useAppStore.getState().reviewedToday).toBe(0)

    await click('Tentar de novo')
    await flush()
    expect(hoisted.write).toHaveBeenCalledTimes(2)
    // The payload is computed once and re-sent verbatim — never re-chained.
    expect(hoisted.prepare).toHaveBeenCalledTimes(1)
    expect(hoisted.write.mock.calls[1][0]).toBe(hoisted.write.mock.calls[0][0])
    expect(screen.getByText('Sessão concluída!')).toBeInTheDocument()
  })
})

describe('Learn lesson exit confirmation', () => {
  it('pauses auto-advance while the exit dialog is open', async () => {
    renderLesson()
    await click('intro-a')
    await click('right-a') // correct → feedback + auto-advance armed
    await click(/Início/) // opens the confirm dialog
    await act(async () => {
      vi.advanceTimersByTime(AUTO_ADVANCE_DELAY_MS * 3)
    })
    expect(screen.queryByRole('button', { name: /Próximo/ })).not.toBeInTheDocument() // never shown after a correct answer
    expect(screen.getByRole('status', { hidden: true })).toHaveTextContent('Correto!') // still on the feedback: did not advance
    await click('Continuar lição')
    await act(async () => {
      vi.advanceTimersByTime(AUTO_ADVANCE_DELAY_MS)
    })
    expect(screen.getByRole('status')).toBeEmptyDOMElement() // advanced to drill B (fresh card)
  })

  it('leaving from the error screen discards logs that may have landed', async () => {
    hoisted.write.mockRejectedValue(new Error('offline'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const router = renderLesson()
    await click('intro-a')
    await click('right-a')
    await autoAdvance()
    await click('right-a')
    await autoAdvance()
    await flush()
    await click(/Sair/)
    await click('Sair mesmo assim')
    await flush()
    expect(hoisted.discard).toHaveBeenCalledTimes(1)
    expect(router.state.location.pathname).toBe('/home')
  })

  it('leaves without saving after confirmation', async () => {
    const router = renderLesson()
    await click('intro-a')
    await click('right-a')
    await click(/Início/)
    expect(screen.getByText('Sair da lição?')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/session')

    await click('Sair mesmo assim')
    await flush()
    expect(router.state.location.pathname).toBe('/home')
    expect(hoisted.write).not.toHaveBeenCalled()
    expect(hoisted.persistReview).not.toHaveBeenCalled()
  })

  it('"Continuar lição" keeps the lesson going', async () => {
    const router = renderLesson()
    await click('intro-a')
    await click(/Início/)
    await click('Continuar lição')
    await flush()
    expect(router.state.location.pathname).toBe('/session')
    expect(screen.queryByText('Sair da lição?')).not.toBeInTheDocument()
  })

  it('blocks router navigation (browser back) with the same dialog', async () => {
    const router = renderLesson()
    await click('intro-a')
    await act(async () => {
      void router.navigate('/home')
    })
    expect(screen.getByText('Sair da lição?')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/session')
    await click('Sair mesmo assim')
    await flush()
    expect(router.state.location.pathname).toBe('/home')
  })

  it('registers a beforeunload guard while the lesson is in progress', async () => {
    const add = vi.spyOn(window, 'addEventListener')
    renderLesson()
    await click('intro-a')
    expect(add.mock.calls.some(([type]) => type === 'beforeunload')).toBe(true)
  })

  it('removes the beforeunload guard once the lesson is saved, and on unmount', async () => {
    const remove = vi.spyOn(window, 'removeEventListener')
    const router = renderLesson()
    await click('intro-a')
    await click('right-a')
    await autoAdvance()
    await click('right-a')
    await autoAdvance()
    await flush()
    expect(screen.getByText('Sessão concluída!')).toBeInTheDocument()
    expect(remove.mock.calls.some(([type]) => type === 'beforeunload')).toBe(true)

    remove.mockClear()
    router.unmountTree()
    // nothing left to remove (already removed) and no lingering timers
    expect(vi.getTimerCount()).toBe(0)
  })
})
