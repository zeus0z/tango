/**
 * Regression: after a WRONG answer + Next, the item is moved to the end of the
 * plan and currentIndex does not change. With the REAL card components (not
 * fakes) the next same-type card must be a fresh, interactive instance.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, act, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'

vi.mock('@/lib/supabase', () => ({ supabase: { from: vi.fn() } }))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock('@/features/cards/utils/speak', () => ({ playKana: vi.fn(), playAnswerKana: vi.fn() }))
// jsdom never completes the wrong-answer shake animation, so report completion
// as soon as feedback leaves 'idle'. The real CardTypeA/B logic stays untouched.
vi.mock('@/features/cards/components/AnswerFeedback', async () => {
  const React = await import('react')
  return {
    AnswerFeedback: ({
      feedback,
      onAnimationComplete,
      className,
      children,
    }: {
      feedback: string
      onAnimationComplete?: () => void
      className?: string
      children?: React.ReactNode
    }) => {
      React.useEffect(() => {
        if (feedback !== 'idle') onAnimationComplete?.()
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [feedback])
      return React.createElement('div', { className }, children)
    },
  }
})
vi.mock('framer-motion', async (importOriginal) => {
  const actual = await importOriginal<typeof import('framer-motion')>()
  return { ...actual, AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</> }
})

import { SessionCardView } from './SessionCardView'
import { useAppStore } from '@/lib/store'
import type { Card } from '@/types'
import type { TeachingItem } from '../utils/buildSession'

const mk = (id: string, character: string, romaji: string) =>
  ({
    id,
    character,
    romaji,
    type: 'hiragana',
    group_name: 'vowel',
    genki_order: 1,
    derives_from: null,
    mnemonics_pt: [],
  }) as unknown as Card

const A = mk('c-a', 'あ', 'a')
const I = mk('c-i', 'い', 'i')

const renderPlan = (plan: TeachingItem[]) =>
  renderView(<SessionCardView mode="learn" teachingPlan={plan} userId="u1" />)

function renderView(element: React.ReactElement) {
  const router = createMemoryRouter(
    [{ path: '/session', element }],
    { initialEntries: ['/session'] },
  )
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

// The real cards report their answer after a short flash (~600ms), so let it elapse.
const tap = async (el: HTMLElement) => {
  await act(async () => {
    fireEvent.click(el)
    vi.advanceTimersByTime(700)
  })
}

describe('wrong-answer requeue with real CardTypeA', () => {
  it('shows a fresh, interactive card after the wrong one is moved to the end (TypeA)', async () => {
    renderPlan([
      { kind: 'drill', card: A, cardType: 'A' },
      { kind: 'drill', card: I, cardType: 'A' },
    ])

    await tap(screen.getByRole('button', { name: 'ka', exact: true })) // wrong for あ
    await tap(screen.getByRole('button', { name: /Próximo/ }))

    // Now い is shown; its grid must accept a tap and report the answer.
    expect(screen.queryByRole('button', { name: /Próximo/ })).not.toBeInTheDocument()
    await tap(screen.getByRole('button', { name: 'i', exact: true })) // correct for い
    expect(screen.getByRole('status')).toHaveTextContent('Correto!')
    expect(screen.queryByRole('button', { name: /Próximo/ })).not.toBeInTheDocument() // correct → auto-advance, no Next
  })
})

describe('wrong-answer requeue with real CardTypeB', () => {
  it('shows a fresh, interactive card after the wrong one is moved to the end (TypeB)', async () => {
    // CardTypeB reports its answer when a framer-motion animation completes,
    // which needs real timers in jsdom.
    vi.useRealTimers()
    renderPlan([
      { kind: 'drill', card: A, cardType: 'B' },
      { kind: 'drill', card: I, cardType: 'B' },
    ])

    const tiles = () => screen.getAllByRole('button').filter((b) => b.querySelector('span[lang="ja"]'))
    fireEvent.click(tiles().find((b) => !b.textContent?.includes('あ'))!) // wrong
    fireEvent.click(await screen.findByRole('button', { name: /Próximo/ }))

    await waitFor(() => expect(screen.queryByRole('button', { name: /Próximo/ })).not.toBeInTheDocument())
    fireEvent.click(tiles().find((b) => b.textContent?.includes('い'))!) // correct for い
    expect(await screen.findByText('Correto!')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Próximo/ })).not.toBeInTheDocument() // correct → auto-advance, no Next
  })
})

describe('wrong-answer requeue in Review All', () => {
  beforeEach(() => useAppStore.setState({ easyReview: true }))

  it('gives a fresh, interactive card when the missed card is the only one left', async () => {
    vi.useRealTimers()
    renderView(<SessionCardView mode="review" initialQueue={[A]} userId="u1" newCardIds={new Set()} />)

    const tiles = () => screen.getAllByRole('button').filter((b) => b.querySelector('span[lang="ja"]'))
    fireEvent.click(tiles().find((b) => !b.textContent?.includes('あ'))!) // wrong
    fireEvent.click(await screen.findByRole('button', { name: /Próximo/ }))

    // Same card, same index: it must still come back unanswered and tappable.
    await waitFor(() => expect(screen.queryByText('Opção correta')).not.toBeInTheDocument())
    fireEvent.click(tiles().find((b) => b.textContent?.includes('あ'))!)
    expect(await screen.findByRole('button', { name: 'Bom' })).toBeInTheDocument()
  })
})
