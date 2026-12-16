import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, act, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const hoisted = vi.hoisted(() => ({
  playRustle: vi.fn(),
  playThud: vi.fn(),
  playChord: vi.fn(),
  stopSfx: vi.fn(),
  unlockAudio: vi.fn(),
  burst: vi.fn(),
  ring: vi.fn(),
  clear: vi.fn(),
}))

vi.mock('@/lib/sfx', () => ({
  playRustle: hoisted.playRustle,
  playThud: hoisted.playThud,
  playChord: hoisted.playChord,
  stopSfx: hoisted.stopSfx,
  unlockAudio: hoisted.unlockAudio,
  getPersistedSfxEnabled: () => true,
}))
vi.mock('@/lib/particles', () => ({
  createParticles: () => ({
    burst: hoisted.burst,
    ring: hoisted.ring,
    clear: hoisted.clear,
    destroy: vi.fn(),
  }),
  tokenColor: () => 'hsl(0 0% 50%)',
  brandColors: () => ['hsl(0 0% 50%)'],
}))

import { ReviewCelebrationSummary } from './ReviewCelebrationSummary'

function mockReducedMotion(reduced: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: reduced && query.includes('prefers-reduced-motion'),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))
}

function renderSummary() {
  return render(
    <MemoryRouter>
      <ReviewCelebrationSummary totalReviewed={24} totalCorrect={22} newLearned={0} />
    </MemoryRouter>,
  )
}

const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms)
  })
const root = () => screen.getByTestId('review-celebration')
const ctaRevealed = () =>
  screen.getByRole('button', { name: 'Voltar ao início' }).closest('[data-revealed]')?.getAttribute('data-revealed')

beforeEach(() => {
  vi.useFakeTimers()
  mockReducedMotion(false)
  Object.values(hoisted).forEach((fn) => fn.mockClear())
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('ReviewCelebrationSummary (2b)', () => {
  it('exposes the stamp with its pt-BR translation', () => {
    renderSummary()
    const stamp = screen.getByRole('img', { name: 'Concluído' })
    expect(stamp).toBeInTheDocument()
    expect(stamp).toHaveTextContent('完了')
  })

  it('rustle, thud + shake + ink dust on impact, then the summary reveals (~1.75 s)', async () => {
    renderSummary()
    expect(screen.getByTestId('hanko-stamp')).toHaveStyle({ opacity: '0' })
    expect(ctaRevealed()).toBe('false')

    await advance(250)
    expect(hoisted.playRustle).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('hanko-stamp')).toHaveStyle({ opacity: '1' })
    expect(hoisted.playThud).not.toHaveBeenCalled()

    await advance(200) // t = 450
    expect(hoisted.playThud).toHaveBeenCalledTimes(1)
    expect(hoisted.ring).toHaveBeenCalledTimes(1)
    expect(hoisted.burst).toHaveBeenCalledTimes(1)
    expect(root().className).toContain('animate-screen-shake')

    await advance(900) // t = 1350
    expect(ctaRevealed()).toBe('true')
    expect(root()).toHaveAttribute('data-state', 'playing')

    await advance(400) // t = 1750
    expect(root()).toHaveAttribute('data-state', 'final')
    expect(screen.getByText('Sessão concluída!')).toBeInTheDocument()
    expect(screen.getByText('24')).toBeInTheDocument()
    expect(screen.getByText('92%')).toBeInTheDocument()
  })

  it('focuses the CTA at the end state and announces the title politely', async () => {
    renderSummary()
    expect(screen.getByRole('status')).toBeInTheDocument()
    await advance(1750)
    expect(screen.getByRole('button', { name: 'Voltar ao início' })).toHaveFocus()
  })

  it('has no streak stat', () => {
    renderSummary()
    expect(screen.queryByText(/sequência/i)).not.toBeInTheDocument()
  })

  it('tap anywhere skips to the end state and silences the sound', async () => {
    renderSummary()
    await advance(300)
    fireEvent.click(root())
    expect(hoisted.stopSfx).toHaveBeenCalled()
    expect(root()).toHaveAttribute('data-state', 'final')
    expect(screen.getByTestId('hanko-stamp')).toHaveStyle({ opacity: '1' })
    expect(ctaRevealed()).toBe('true')

    await advance(3000)
    expect(hoisted.playThud).not.toHaveBeenCalled()
    expect(hoisted.burst).not.toHaveBeenCalled()
  })

  it('reduced motion: static end state, no thud or particles, one soft chord', async () => {
    mockReducedMotion(true)
    renderSummary()
    expect(root()).toHaveAttribute('data-state', 'final')
    expect(screen.getByTestId('hanko-stamp')).toHaveStyle({ opacity: '1' })
    expect(root().className).not.toContain('animate-screen-shake')
    expect(screen.getByTestId('hanko-stamp').className).not.toContain('animate-stamp-fall')
    expect(ctaRevealed()).toBe('true')

    await advance(3000)
    expect(hoisted.playRustle).not.toHaveBeenCalled()
    expect(hoisted.playThud).not.toHaveBeenCalled()
    expect(hoisted.burst).not.toHaveBeenCalled()
    expect(hoisted.playChord).toHaveBeenCalledTimes(1)
    expect(hoisted.playChord).toHaveBeenCalledWith(0.5, 1.2)
  })
})
