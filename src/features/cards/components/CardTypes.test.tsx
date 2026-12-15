import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import type { Card } from '@/types'
import { t } from '@/lib/constants/strings'
import { CardTypeA } from './CardTypeA'
import { CardTypeB } from './CardTypeB'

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
})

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
      fireEvent.click(screen.getByRole('button', { name: 'ka' }))
      fireEvent.click(screen.getByRole('button', { name: 'a' }))
      vi.advanceTimersByTime(700)
      expect(onAnswer).toHaveBeenCalledTimes(1)
      expect(onAnswer).toHaveBeenCalledWith(false)
    } finally {
      vi.useRealTimers()
    }
  })
})
