import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, act, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { MasteryState } from '@/types'

const hoisted = vi.hoisted(() => ({
  playTileDing: vi.fn(),
  playChord: vi.fn(),
  stopSfx: vi.fn(),
  unlockAudio: vi.fn(),
  burst: vi.fn(),
  ring: vi.fn(),
  clear: vi.fn(),
  mastery: {
    data: undefined as Record<string, MasteryState> | undefined,
    isFetching: false,
  },
}))

vi.mock('@/lib/sfx', () => ({
  playTileDing: hoisted.playTileDing,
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
vi.mock('@/features/home/hooks/useHomeData', () => ({
  useCharacterMasteryMap: () => ({
    data: hoisted.mastery.data,
    isFetching: hoisted.mastery.isFetching,
    isLoading: false,
    error: null,
  }),
}))

import { LearnCelebrationSummary } from './LearnCelebrationSummary'

const STATS = { totalReviewed: 15, totalCorrect: 14, newLearned: 5 }
const KA_ROW = ['か', 'き', 'く', 'け', 'こ']

function mockReducedMotion(reduced: boolean) {
  vi.stubGlobal(
    'matchMedia',
    (query: string) => ({
      matches: reduced && query.includes('prefers-reduced-motion'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }),
  )
}

function renderSummary(chars: string[] = KA_ROW) {
  return render(
    <MemoryRouter>
      <LearnCelebrationSummary userId="u1" learnedCharacters={chars} {...STATS} />
    </MemoryRouter>,
  )
}

const tile = (c: string) => document.querySelector<HTMLElement>(`[data-character="${c}"]`)!
const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms)
  })
const root = () => screen.getByTestId('learn-celebration')

beforeEach(() => {
  vi.useFakeTimers()
  mockReducedMotion(false)
  hoisted.mastery.data = {
    あ: 'Review',
    い: 'Review',
    う: 'Review',
    え: 'Learning',
    お: 'Learning',
    // post-save state of the lesson's kana
    ...Object.fromEntries(KA_ROW.map((c) => [c, 'Learning' as MasteryState])),
    ぱ: 'Learning',
  }
  hoisted.mastery.isFetching = false
  Object.values(hoisted).forEach((v) => {
    if (typeof v === 'function' && 'mockClear' in v) v.mockClear()
  })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('LearnCelebrationSummary (1a)', () => {
  it('starts with only the lesson kana grey; other kana keep their real status', async () => {
    renderSummary()
    await advance(100)
    for (const c of KA_ROW) expect(tile(c)).toHaveClass('bg-status-unseen')
    expect(tile('あ')).toHaveClass('bg-status-reviewing')
    expect(tile('え')).toHaveClass('bg-status-learning')
    expect(tile('さ')).toHaveClass('bg-status-unseen')
    expect(root()).toHaveAttribute('data-state', 'playing')
  })

  it('pops the lesson kana one by one with a rising ding, then the chord and summary', async () => {
    renderSummary()

    await advance(350)
    expect(hoisted.playTileDing.mock.calls).toEqual([[0]])
    expect(tile('か')).toHaveClass('bg-status-learning')
    expect(tile('か')).toHaveAttribute('data-effect', 'pop')
    expect(tile('き')).toHaveClass('bg-status-unseen')
    expect(hoisted.burst).toHaveBeenCalledTimes(1)
    expect(hoisted.ring).toHaveBeenCalledTimes(1)

    await advance(270 * 4)
    expect(hoisted.playTileDing.mock.calls.map((c) => c[0])).toEqual([0, 1, 2, 3, 4])
    expect(hoisted.playChord).not.toHaveBeenCalled()
    // the tile not in the lesson never animates
    expect(tile('さ')).not.toHaveAttribute('data-effect')
    expect(screen.getByRole('button', { name: 'Voltar ao início' }).closest('[data-revealed]')).toHaveAttribute(
      'data-revealed',
      'false',
    )

    await advance(400) // closing chord + summary reveal
    expect(hoisted.playChord).toHaveBeenCalledTimes(1)
    expect(tile('こ')).toHaveAttribute('data-effect', 'pulse')

    await advance(700)
    expect(root()).toHaveAttribute('data-state', 'final')
    expect(screen.getByRole('button', { name: 'Voltar ao início' }).closest('[data-revealed]')).toHaveAttribute(
      'data-revealed',
      'true',
    )
    expect(screen.getByText('Sessão concluída!')).toBeInTheDocument()
  })

  it('animates dakuten kana taught in the lesson, filling to their real status', async () => {
    hoisted.mastery.data = { ...hoisted.mastery.data, ぱ: 'Review' }
    renderSummary(['は', 'ぱ'])
    await advance(100)
    expect(tile('ぱ')).toHaveClass('bg-status-unseen')

    await advance(300)
    await advance(270)
    expect(hoisted.playTileDing.mock.calls.map((c) => c[0])).toEqual([0, 1])
    expect(tile('ぱ')).toHaveClass('bg-status-reviewing')
    expect(tile('ぱ')).toHaveAttribute('data-effect', 'pop')
    // an untouched dakuten tile stays put
    expect(tile('ば')).not.toHaveAttribute('data-effect')
    expect(tile('ば')).toHaveClass('bg-status-unseen')
  })

  it('continues the scale for lessons with more than 5 kana (and ignores non-map characters)', async () => {
    const seven = ['か', 'き', 'く', 'け', 'こ', 'さ', 'し', 'x']
    renderSummary(seven)
    await advance(5000)
    expect(hoisted.playTileDing.mock.calls.map((c) => c[0])).toEqual([0, 1, 2, 3, 4, 5, 6])
    expect(root()).toHaveAttribute('data-state', 'final')
  })

  it('falls back to "Aprendendo" when the saved state is not available', async () => {
    hoisted.mastery.data = {}
    renderSummary(['か'])
    await advance(1000)
    expect(tile('か')).toHaveClass('bg-status-learning')
  })

  it('waits for the post-save map before animating, but shows the title meanwhile', async () => {
    hoisted.mastery.isFetching = true
    renderSummary()
    await advance(700)
    expect(hoisted.playTileDing).not.toHaveBeenCalled()
    expect(root()).toHaveAttribute('data-state', 'waiting')
    expect(screen.getByText('Sessão concluída!').closest('[data-revealed]')).toHaveAttribute('data-revealed', 'true')
  })

  it('a slow refetch (max 0.8 s) falls through to the saved-state fallback and animates', async () => {
    hoisted.mastery.isFetching = true
    renderSummary()
    await advance(800)
    await advance(400) // first pop
    expect(hoisted.playTileDing).toHaveBeenCalledTimes(1)
    expect(root()).toHaveAttribute('data-state', 'playing')
  })

  it('a refetch in the middle of the run neither stalls nor restarts it', async () => {
    const { rerender } = renderSummary()
    await advance(900) // か き く popped
    expect(hoisted.playTileDing).toHaveBeenCalledTimes(3)

    hoisted.mastery.isFetching = true // background refetch (window focus ...)
    rerender(
      <MemoryRouter>
        <LearnCelebrationSummary userId="u1" learnedCharacters={[...KA_ROW]} {...STATS} />
      </MemoryRouter>,
    )
    expect(root()).toHaveAttribute('data-state', 'playing')
    await advance(4000)
    expect(hoisted.playTileDing.mock.calls.map((c) => c[0])).toEqual([0, 1, 2, 3, 4])
    expect(hoisted.playChord).toHaveBeenCalledTimes(1)
    expect(root()).toHaveAttribute('data-state', 'final')
  })

  it('leaves no timers behind when unmounted mid-animation', async () => {
    const { unmount } = renderSummary()
    await advance(900)
    expect(vi.getTimerCount()).toBeGreaterThan(0)
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('without a saved map (fetch failed) it skips the animation and shows the summary', async () => {
    hoisted.mastery.data = undefined
    renderSummary()
    await advance(800)
    await advance(100)
    expect(root()).toHaveAttribute('data-state', 'final')
    expect(hoisted.playTileDing).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Voltar ao início' })).toBeInTheDocument()
  })

  it('a map arriving after the wait cap does not start the animation late', async () => {
    hoisted.mastery.data = undefined
    hoisted.mastery.isFetching = true
    const { rerender } = renderSummary()
    await advance(900)
    expect(root()).toHaveAttribute('data-state', 'final')
    expect(screen.getByRole('button', { name: 'Voltar ao início' })).toHaveFocus()

    hoisted.mastery.data = { か: 'Learning' }
    hoisted.mastery.isFetching = false
    rerender(
      <MemoryRouter>
        <LearnCelebrationSummary userId="u1" learnedCharacters={[...KA_ROW]} {...STATS} />
      </MemoryRouter>,
    )
    await advance(5000)
    expect(root()).toHaveAttribute('data-state', 'final')
    expect(hoisted.playTileDing).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Voltar ao início' })).toHaveFocus()
  })

  it('moves focus to the CTA when the end state is reached (and the title is a polite live region)', async () => {
    renderSummary()
    await advance(100)
    expect(screen.getByRole('status')).toBeInTheDocument()
    await advance(5000)
    expect(screen.getByRole('button', { name: 'Voltar ao início' })).toHaveFocus()
  })

  it('tapping the CTA does not trigger the skip', async () => {
    renderSummary()
    await advance(900)
    fireEvent.click(screen.getByRole('button', { name: 'Voltar ao início', hidden: true }))
    expect(hoisted.stopSfx).not.toHaveBeenCalled()
  })

  it('tap anywhere skips to the end state and silences the sound', async () => {
    renderSummary()
    await advance(900) // mid-sequence: か き く popped
    expect(hoisted.playTileDing).toHaveBeenCalledTimes(3)

    fireEvent.click(root())
    expect(hoisted.stopSfx).toHaveBeenCalled()
    expect(hoisted.unlockAudio).toHaveBeenCalled()
    expect(root()).toHaveAttribute('data-state', 'final')
    for (const c of KA_ROW) expect(tile(c)).toHaveClass('bg-status-learning')
    expect(screen.getByRole('button', { name: 'Voltar ao início' }).closest('[data-revealed]')).toHaveAttribute(
      'data-revealed',
      'true',
    )

    // nothing else plays afterwards
    await advance(5000)
    expect(hoisted.playTileDing).toHaveBeenCalledTimes(3)
    expect(hoisted.playChord).not.toHaveBeenCalled()
  })

  it('reduced motion: static end state, no pops or particles, one soft chord', async () => {
    mockReducedMotion(true)
    renderSummary()
    await advance(0)
    expect(root()).toHaveAttribute('data-state', 'final')
    for (const c of KA_ROW) {
      expect(tile(c)).toHaveClass('bg-status-learning')
      expect(tile(c)).not.toHaveAttribute('data-effect')
    }
    await advance(5000)
    expect(hoisted.playTileDing).not.toHaveBeenCalled()
    expect(hoisted.burst).not.toHaveBeenCalled()
    expect(hoisted.playChord).toHaveBeenCalledTimes(1)
    expect(hoisted.playChord).toHaveBeenCalledWith(0.5, 1.2)
  })
})
