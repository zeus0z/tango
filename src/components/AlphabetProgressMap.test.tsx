import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { AlphabetProgressMap } from './AlphabetProgressMap'

const progress = { あ: 'Review', い: 'Mastered', う: 'Learning' } as const

describe('AlphabetProgressMap edit mode', () => {
  it('renders all 71 hiragana including dakuten and handakuten', () => {
    render(<AlphabetProgressMap progress={{}} size="lg" />)
    expect(screen.getAllByRole('gridcell')).toHaveLength(71)
    expect(screen.getByLabelText(/^ぱ \(pa\)/)).toBeInTheDocument()
  })

  it('toggles selectable cells and ignores dimmed (Revisando/Dominado) ones', () => {
    const onToggle = vi.fn()
    const onCellPress = vi.fn()
    render(
      <AlphabetProgressMap
        progress={progress}
        size="lg"
        onCellPress={onCellPress}
        edit={{
          selected: new Set(),
          isSelectable: (c) => !['あ', 'い'].includes(c),
          onToggle,
        }}
      />,
    )

    const dimmed = screen.getByLabelText(/^あ \(a\)/)
    expect(dimmed).toBeDisabled()
    fireEvent.click(dimmed)

    fireEvent.click(screen.getByLabelText(/^う \(u\)/)) // Aprendendo can be promoted
    fireEvent.click(screen.getByLabelText(/^ぱ \(pa\)/)) // handakuten is markable

    expect(onToggle.mock.calls.map((c) => c[0])).toEqual(['う', 'ぱ'])
    expect(onCellPress).not.toHaveBeenCalled()
  })

  it('previews selected cells as Revisando with a check badge', () => {
    render(
      <AlphabetProgressMap
        progress={progress}
        size="lg"
        edit={{ selected: new Set(['ぬ']), isSelectable: () => true, onToggle: vi.fn() }}
      />,
    )
    const cell = screen.getByRole('gridcell', { name: /^ぬ \(nu\) — Revisando/ })
    expect(cell).toHaveAttribute('aria-pressed', 'true')
    expect(cell.className).toContain('bg-status-reviewing')
  })

  it('keeps opening the detail dialog (onCellPress) outside edit mode', () => {
    const onCellPress = vi.fn()
    render(<AlphabetProgressMap progress={progress} size="lg" onCellPress={onCellPress} />)
    fireEvent.click(screen.getByLabelText(/^あ \(a\)/))
    expect(onCellPress).toHaveBeenCalledWith('あ')
  })
})
