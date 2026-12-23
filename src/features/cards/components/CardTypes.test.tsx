import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, within, act } from '@testing-library/react'
import type { Card } from '@/types'
import { t } from '@/lib/constants/strings'
import { CardTypeA } from './CardTypeA'
import { CardTypeB } from './CardTypeB'
import { playAnswerKana } from '../utils/speak'

// jsdom has no audio playback.
vi.mock('../utils/speak', () => ({ playKana: vi.fn(), playAnswerKana: vi.fn() }))

// Controls the SHOW_MNEMONICS flag per test.
const flags = vi.hoisted(() => ({ SHOW_MNEMONICS: false }))
vi.mock('@/lib/constants/features', () => ({
  get SHOW_MNEMONICS() {
    return flags.SHOW_MNEMONICS
  },
}))

const card = {
  id: 'c1',
  character: 'あ',
  romaji: 'a',
  type: 'hiragana',
  group_name: 'vowel',
  genki_order: 1,
  mnemonics_pt: ['Uma abelha pousada'],
} as unknown as Card

beforeEach(() => {
  flags.SHOW_MNEMONICS = false
  vi.mocked(playAnswerKana).mockClear()
})

const ga = { ...card, id: 'c2', character: 'が', romaji: 'ga' } as Card

const tilesOf = (container: HTMLElement) =>
  Array.from(container.querySelectorAll<HTMLButtonElement>('button:has(span[lang="ja"])'))

/** The element AnswerFeedback colours around a CardTypeB tile button. */
const frameOf = (tile: HTMLElement) => tile.parentElement!

describe('CardTypeB', () => {
  it('shows the answer options immediately, without a tap to reveal', () => {
    render(<CardTypeB card={card} onAnswer={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'あ' })).toBeInTheDocument()
    // 6 option tiles + the speaker button
    expect(screen.getAllByRole('button')).toHaveLength(7)
  })

  it('does not render the mnemonic button while SHOW_MNEMONICS is off', () => {
    render(<CardTypeB card={card} onAnswer={vi.fn()} />)
    expect(screen.queryByText(t.common.showMnemonic)).not.toBeInTheDocument()
  })

  it('renders the mnemonic button when SHOW_MNEMONICS is on', () => {
    flags.SHOW_MNEMONICS = true
    render(<CardTypeB card={card} onAnswer={vi.fn()} />)
    expect(screen.getByText(t.common.showMnemonic)).toBeInTheDocument()
  })

  it('calls onAnswer once when a tile is tapped and ignores a second tap', async () => {
    const onAnswer = vi.fn()
    const { container } = render(<CardTypeB card={card} onAnswer={onAnswer} />)
    const correct = screen.getByRole('button', { name: 'あ' })
    fireEvent.click(correct)
    // onAnswer fires when the feedback animation completes (jsdom: may be async).
    await vi.waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1))
    expect(onAnswer).toHaveBeenCalledWith(true)

    const tiles = Array.from(container.querySelectorAll<HTMLButtonElement>('button:has(span[lang="ja"])'))
    expect(tiles).toHaveLength(6)
    tiles.forEach((tile) => fireEvent.click(tile))
    fireEvent.click(correct)
    await new Promise((r) => setTimeout(r, 100))
    expect(onAnswer).toHaveBeenCalledTimes(1)
  })
})

describe('CardTypeA', () => {
  it('shows the romaji grid immediately and hides the mnemonic button', () => {
    render(<CardTypeA card={card} onAnswer={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'ka' })).toBeInTheDocument()
    expect(screen.queryByText(t.common.showMnemonic)).not.toBeInTheDocument()
  })

  it('renders the mnemonic button when SHOW_MNEMONICS is on', () => {
    flags.SHOW_MNEMONICS = true
    render(<CardTypeA card={card} onAnswer={vi.fn()} />)
    expect(screen.getByText(t.common.showMnemonic)).toBeInTheDocument()
  })

  it('answers on the first cell tap only', async () => {
    vi.useFakeTimers()
    try {
      const onAnswer = vi.fn()
      render(<CardTypeA card={card} onAnswer={onAnswer} />)
      const second = screen.getByRole('button', { name: 'a' })
      fireEvent.click(screen.getByRole('button', { name: 'ka' }))
      fireEvent.click(second) // its accessible name changes once it is marked correct
      vi.advanceTimersByTime(700)
      expect(onAnswer).toHaveBeenCalledTimes(1)
      expect(onAnswer).toHaveBeenCalledWith(false)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('answer audio and correct-option marking: CardTypeB', () => {
  it.each(['right', 'wrong'])('plays the correct kana once, at the tap (%s answer)', async (kind) => {
    const onAnswer = vi.fn()
    const { container } = render(<CardTypeB card={card} onAnswer={onAnswer} />)
    const tile = tilesOf(container).find((b) => b.textContent!.includes('あ') === (kind === 'right'))!
    expect(playAnswerKana).not.toHaveBeenCalled()

    fireEvent.click(tile)
    expect(playAnswerKana).toHaveBeenCalledExactlyOnceWith('あ', 'a')
    expect(onAnswer).not.toHaveBeenCalled()

    tilesOf(container).forEach((b) => fireEvent.click(b))
    await vi.waitFor(() => expect(onAnswer).toHaveBeenCalled())
    expect(playAnswerKana).toHaveBeenCalledTimes(1)
  })

  it('has no mark before answering', () => {
    render(<CardTypeB card={card} onAnswer={vi.fn()} />)
    expect(screen.queryByTestId('correct-mark')).not.toBeInTheDocument()
  })

  it('marks the correct tile on a right answer', () => {
    render(<CardTypeB card={card} onAnswer={vi.fn()} />)
    const tile = screen.getByRole('button', { name: 'あ' })
    fireEvent.click(tile)
    expect(within(tile).getByText(t.session.correctOption)).toBeInTheDocument()
    expect(screen.getAllByTestId('correct-mark')).toHaveLength(1)
  })

  it('shows red on the tapped tile, green on the correct one, and reports false once', async () => {
    const onAnswer = vi.fn()
    const { container } = render(<CardTypeB card={card} onAnswer={onAnswer} />)
    const tiles = tilesOf(container)
    const correct = tiles.find((b) => b.textContent!.includes('あ'))!
    const wrong = tiles.find((b) => b !== correct)!

    fireEvent.click(wrong)

    expect(frameOf(wrong)).toHaveClass('border-danger-border')
    expect(frameOf(correct)).toHaveClass('border-success-border')
    expect(within(correct).getByTestId('correct-mark')).toBeInTheDocument()
    expect(screen.getAllByTestId('correct-mark')).toHaveLength(1)
    tiles
      .filter((b) => b !== correct && b !== wrong)
      .forEach((b) => {
        expect(frameOf(b)).not.toHaveClass('border-success-border')
        expect(frameOf(b)).not.toHaveClass('border-danger-border')
      })

    await vi.waitFor(() => expect(onAnswer).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 800)) // let every tile animation finish
    expect(onAnswer).toHaveBeenCalledExactlyOnceWith(false)
  })
})

describe('answer audio and correct-option marking: CardTypeA', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  const cell = (name: string) => screen.getByRole('button', { name })

  it.each(['a', 'ka'])('plays the correct kana once, at the tap (tapping %s)', (romaji) => {
    const onAnswer = vi.fn()
    render(<CardTypeA card={card} onAnswer={onAnswer} />)
    const tapped = cell(romaji)
    const other = cell('sa')

    fireEvent.click(tapped)
    expect(playAnswerKana).toHaveBeenCalledExactlyOnceWith('あ', 'a')
    expect(onAnswer).not.toHaveBeenCalled()

    fireEvent.click(other)
    act(() => vi.advanceTimersByTime(700))
    expect(playAnswerKana).toHaveBeenCalledTimes(1)
    expect(onAnswer).toHaveBeenCalledTimes(1)
  })

  it('marks the correct cell green after a wrong answer, not before', () => {
    render(<CardTypeA card={card} onAnswer={vi.fn()} />)
    const correct = cell('a')
    const wrong = cell('ka')
    expect(screen.queryByTestId('correct-mark')).not.toBeInTheDocument()

    fireEvent.click(wrong)

    expect(wrong).toHaveClass('border-danger-border')
    expect(correct).toHaveClass('border-success-border')
    expect(within(correct).getByTestId('correct-mark')).toBeInTheDocument()
    expect(screen.getAllByTestId('correct-mark')).toHaveLength(1)
  })

  it('shows an off-chart correct sound (が, "ga") only after answering', () => {
    render(<CardTypeA card={ga} onAnswer={vi.fn()} />)
    expect(screen.queryByText('ga')).not.toBeInTheDocument()
    const wrong = cell('ka')

    fireEvent.click(wrong)

    const extra = screen.getByText('ga')
    expect(extra.tagName).toBe('DIV')
    expect(extra).toHaveClass('border-success-border')
    expect(within(extra).getByTestId('correct-mark')).toBeInTheDocument()
    expect(playAnswerKana).toHaveBeenCalledExactlyOnceWith('が', 'ga')
  })
})
