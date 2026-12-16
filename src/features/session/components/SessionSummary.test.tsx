import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

vi.mock('@/lib/sfx', () => ({
  unlockAudio: vi.fn(),
  stopSfx: vi.fn(),
  playChord: vi.fn(),
  playTileDing: vi.fn(),
  playRustle: vi.fn(),
  playThud: vi.fn(),
  getPersistedSfxEnabled: () => true,
}))
vi.mock('@/features/home/hooks/useHomeData', () => ({
  useCharacterMasteryMap: () => ({ data: {}, isFetching: false, isLoading: false, error: null }),
}))

import { SessionSummary } from './SessionSummary'

const stats = { totalReviewed: 3, totalCorrect: 3, newLearned: 3 }
const renderIt = (props: Partial<Parameters<typeof SessionSummary>[0]>) =>
  render(
    <MemoryRouter>
      <SessionSummary {...stats} {...props} />
    </MemoryRouter>,
  )

describe('SessionSummary', () => {
  it('review mode shows the stamp celebration', () => {
    renderIt({ mode: 'review' })
    expect(screen.getByTestId('review-celebration')).toBeInTheDocument()
  })

  it('learn mode shows the map celebration when kana were learned', () => {
    renderIt({ mode: 'learn', userId: 'u1', learnedCharacters: ['か'] })
    expect(screen.getByTestId('learn-celebration')).toBeInTheDocument()
    expect(document.querySelectorAll('[role="gridcell"]').length).toBe(71)
  })

  it('learn mode with nothing new (or non-map characters) keeps the plain summary', () => {
    renderIt({ mode: 'learn', userId: 'u1', learnedCharacters: [] })
    renderIt({ mode: 'learn', userId: 'u1', learnedCharacters: ['x'] })
    expect(screen.queryByTestId('learn-celebration')).not.toBeInTheDocument()
    expect(screen.getAllByText('Sessão concluída!')).toHaveLength(2)
  })
})
