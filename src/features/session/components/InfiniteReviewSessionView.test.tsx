import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, act, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

vi.mock('framer-motion', async () => {
  const React = await import('react')
  const passthrough = ({ children }: Record<string, unknown>) =>
    React.createElement('div', null, children as React.ReactNode)
  return { AnimatePresence: ({ children }: { children: React.ReactNode }) => children, motion: { div: passthrough } }
})
vi.mock('@/features/cards', () => ({
  CardTypeB: ({ card, onAnswer }: { card: { id: string }; onAnswer: (c: boolean) => void }) => (
    <div data-testid="card">
      <span>card-{card.id}</span>
      <button onClick={() => onAnswer(true)}>right</button>
      <button onClick={() => onAnswer(false)}>wrong</button>
    </div>
  ),
}))

import { InfiniteReviewSessionView } from './InfiniteReviewSessionView'
import { AUTO_ADVANCE_DELAY_MS } from '../hooks/useAutoAdvance'
import { useAppStore } from '@/lib/store'
import type { Card } from '@/types'

const cards = [{ id: 'x' }, { id: 'y' }] as unknown as Card[]
const shown = () => screen.getByText(/^card-/).textContent

beforeEach(() => {
  vi.useFakeTimers()
  useAppStore.setState({ easyReview: true })
})
afterEach(() => vi.useRealTimers())

const setup = () =>
  render(
    <MemoryRouter>
      <InfiniteReviewSessionView cards={cards} />
    </MemoryRouter>,
  )

describe('Infinite Review auto-advance', () => {
  it('advances after the delay on a correct answer', async () => {
    setup()
    const first = shown()
    await act(async () => {
      fireEvent.click(screen.getByText('right'))
    })
    expect(shown()).toBe(first)
    expect(screen.queryByRole('button', { name: /Próximo/ })).not.toBeInTheDocument() // no Next after a correct answer
    expect(screen.getByRole('status')).toHaveTextContent('Correto!')
    await act(async () => {
      vi.advanceTimersByTime(AUTO_ADVANCE_DELAY_MS)
    })
    expect(shown()).not.toBe(first)
  })

  it('does not advance on a wrong answer', async () => {
    setup()
    const first = shown()
    await act(async () => {
      fireEvent.click(screen.getByText('wrong'))
    })
    await act(async () => {
      vi.advanceTimersByTime(AUTO_ADVANCE_DELAY_MS * 5)
    })
    expect(shown()).toBe(first)
    expect(screen.getByRole('button', { name: /Próximo/ })).toHaveFocus() // focus moves to Next after a wrong answer
    expect(screen.getByRole('status')).toHaveTextContent('Resposta incorreta')
  })

  it('clears the timer on unmount', async () => {
    const { unmount } = setup()
    await act(async () => {
      fireEvent.click(screen.getByText('right'))
    })
    unmount()
    expect(() => vi.advanceTimersByTime(AUTO_ADVANCE_DELAY_MS * 2)).not.toThrow()
    expect(vi.getTimerCount()).toBe(0)
  })
})
