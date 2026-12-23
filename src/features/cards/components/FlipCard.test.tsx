import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'

vi.mock('../utils/speak', () => ({ playKana: vi.fn() }))

import { FlipCard } from './FlipCard'
import { playKana } from '../utils/speak'
import type { Card } from '@/types'

const card = { id: '1', character: 'ぬ', romaji: 'nu' } as Card
const speaker = () => screen.getByRole('button', { name: 'Reproduzir pronúncia' })

beforeEach(() => vi.mocked(playKana).mockClear())

describe('FlipCard', () => {
  it('does not put the answer in the DOM before the reveal (kana to sound)', () => {
    render(<FlipCard card={card} direction="kana-to-sound" revealed={false} onReveal={vi.fn()} />)
    expect(screen.getByTestId('flip-card').innerHTML).not.toMatch(/\bnu\b/)
    expect(screen.getByTestId('flip-back')).toBeEmptyDOMElement()
    expect(screen.getByTestId('flip-back')).not.toHaveAttribute('aria-label')
    expect(screen.getByText('Qual é o som?')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('does not put the kana in the DOM before the reveal (sound to kana)', () => {
    render(<FlipCard card={card} direction="sound-to-kana" revealed={false} onReveal={vi.fn()} />)
    expect(screen.getByTestId('flip-card').innerHTML).not.toContain('ぬ')
    expect(screen.getByText('Escreva no papel')).toBeInTheDocument()
  })

  it('keeps only the visible face interactive', () => {
    const { rerender } = render(<FlipCard card={card} direction="kana-to-sound" revealed={false} onReveal={vi.fn()} />)
    expect(screen.getByTestId('flip-back')).toHaveAttribute('inert')
    expect(screen.getByTestId('flip-front')).not.toHaveAttribute('inert')

    rerender(<FlipCard card={card} direction="kana-to-sound" revealed onReveal={vi.fn()} />)
    expect(screen.getByTestId('flip-front')).toHaveAttribute('inert')
    expect(screen.getByTestId('flip-back')).not.toHaveAttribute('inert')
    expect(screen.getByRole('group', { name: 'Resposta: ぬ, nu' })).toHaveFocus()
  })

  it('reveals on a tap anywhere on the card', () => {
    const onReveal = vi.fn()
    render(<FlipCard card={card} direction="kana-to-sound" revealed={false} onReveal={onReveal} />)
    fireEvent.click(screen.getByText('Qual é o som?'))
    expect(onReveal).toHaveBeenCalledTimes(1)
  })

  it('plays from the speaker without revealing', () => {
    const onReveal = vi.fn()
    render(<FlipCard card={card} direction="sound-to-kana" revealed={false} onReveal={onReveal} />)
    fireEvent.click(speaker())
    expect(playKana).toHaveBeenCalledWith('ぬ', 'nu')
    expect(onReveal).not.toHaveBeenCalled()
  })
})
