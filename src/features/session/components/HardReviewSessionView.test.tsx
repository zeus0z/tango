import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, act, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

// Mutable: a test can change what the next progress read returns.
const tables = vi.hoisted(() => ({ user_card_progress: { data: null as unknown, error: null } }))
// While held, the old card stays and the new one does not enter (a slow exit).
const slide = vi.hoisted(() => ({ held: false, last: null as React.ReactNode }))

vi.mock('@/lib/supabase', async () => {
  const { createSupabaseMock } = await import('@/test/supabase-mock')
  return { supabase: createSupabaseMock(tables) }
})
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))
vi.mock('@/features/cards/utils/speak', () => ({ playKana: vi.fn(), playAnswerKana: vi.fn(), stopKana: vi.fn() }))
vi.mock('./SessionSummary', () => ({
  SessionSummary: (props: Record<string, unknown>) => <pre data-testid="summary">{JSON.stringify(props)}</pre>,
}))
vi.mock('framer-motion', async (importOriginal) => {
  const actual = await importOriginal<typeof import('framer-motion')>()
  return {
    ...actual,
    AnimatePresence: ({ children }: { children: React.ReactNode }) => {
      if (!slide.held) slide.last = children
      return <>{slide.last}</>
    },
  }
})

import { SessionCardView } from './SessionCardView'
import { TAP_GUARD_MS } from './HardReviewStage'
import { supabase } from '@/lib/supabase'
import { useAppStore } from '@/lib/store'
import { playAnswerKana, stopKana } from '@/features/cards/utils/speak'
import type { Card } from '@/types'

const mk = (id: string, character: string, romaji: string) => ({ id, character, romaji }) as Card
const A = mk('c-a', 'あ', 'a')
const I = mk('c-i', 'い', 'i')

/** Arguments of every write call made on a table. */
function writes(table: string, method: 'upsert' | 'insert') {
  const from = vi.mocked(supabase.from)
  return from.mock.calls.flatMap(([name], i) =>
    name === table
      ? (from.mock.results[i].value as Record<string, ReturnType<typeof vi.fn>>)[method].mock.calls.map((c) => c[0])
      : [],
  )
}

const setup = (cards: Card[], newCardIds = new Set<string>()) =>
  render(
    <MemoryRouter>
      <SessionCardView mode="review" initialQueue={cards} userId="u1" newCardIds={newCardIds} />
    </MemoryRouter>,
  )

const wait = (ms = TAP_GUARD_MS) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const front = () => screen.getByTestId('flip-front').textContent
async function reveal() {
  await wait()
  click('Mostrar resposta')
  await wait()
}

beforeEach(() => {
  vi.useFakeTimers()
  tables.user_card_progress.data = null
  slide.held = false
  vi.mocked(supabase.from).mockClear()
  vi.mocked(playAnswerKana).mockClear()
  vi.mocked(stopKana).mockClear()
  useAppStore.setState({ easyReview: false, reviewedToday: 0, learnedToday: 0 })
})
afterEach(() => vi.useRealTimers())

describe('hard Review All', () => {
  it('guards the footer buttons for a moment and moves focus', async () => {
    setup([A])
    expect(screen.getByRole('button', { name: 'Mostrar resposta' })).toBeDisabled()
    await wait()
    expect(screen.getByRole('button', { name: 'Mostrar resposta' })).toHaveFocus()
    click('Mostrar resposta')
    expect(screen.getByRole('button', { name: 'Errei' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Acertei' })).toBeDisabled()
    expect(screen.getByRole('group', { name: 'Resposta: あ, a' })).toHaveFocus()
    expect(playAnswerKana).toHaveBeenCalledWith('あ', 'a')
    await wait()
    expect(screen.getByRole('button', { name: 'Errei' })).toBeEnabled()
  })

  it('keeps "Mostrar resposta" off until the new card is shown', async () => {
    setup([A, I])
    await reveal()
    slide.held = true
    click('Acertei')
    await wait(TAP_GUARD_MS * 4)
    expect(screen.getByRole('button', { name: 'Mostrar resposta' })).toBeDisabled()
  })

  it('saves once per rating, even on a double click', async () => {
    setup([A, I])
    await reveal()
    const got = screen.getByRole('button', { name: 'Acertei' })
    act(() => {
      got.click()
      got.click()
    })
    await wait()
    expect(writes('review_logs', 'insert')).toHaveLength(1)
    expect(writes('user_card_progress', 'upsert')).toHaveLength(1)
    expect(front()).toContain('Escreva no papel') // the second card, not skipped
  })

  it('plays the clip of a next card that asks by sound', async () => {
    setup([A, I])
    await reveal()
    vi.mocked(playAnswerKana).mockClear()
    vi.mocked(stopKana).mockClear()
    click('Acertei')
    expect(stopKana).toHaveBeenCalled()
    expect(playAnswerKana).toHaveBeenCalledWith('い', 'i')
  })

  it('returns a missed only card, saves Again then Good, and shows the summary', async () => {
    setup([A], new Set(['c-a']))
    await reveal()
    click('Errei')
    expect(front()).toContain('Qual é o som?')
    await reveal()
    const [first] = writes('user_card_progress', 'upsert') as { reps: number }[]
    tables.user_card_progress.data = first
    click('Acertei')
    await wait()

    // The second save schedules from what the first one wrote, not from a new card.
    const [, second] = writes('user_card_progress', 'upsert') as { reps: number }[]
    expect(first.reps).toBe(1)
    expect(second.reps).toBe(2)
    expect(writes('review_logs', 'insert').map((row) => (row as { rating: string }).rating)).toEqual(['Again', 'Good'])
    expect(JSON.parse(screen.getByTestId('summary').textContent!)).toEqual({
      mode: 'review',
      totalReviewed: 2,
      totalCorrect: 1,
      newLearned: 1,
    })
    expect(useAppStore.getState()).toMatchObject({ reviewedToday: 2, learnedToday: 1 })
  })

  it('puts a missed card at the end of the session', async () => {
    setup([A, I])
    await reveal()
    click('Errei')
    expect(screen.getByText('Escreva no papel')).toBeInTheDocument() // い
    await reveal()
    click('Acertei')
    expect(front()).toContain('あ')
  })
})
