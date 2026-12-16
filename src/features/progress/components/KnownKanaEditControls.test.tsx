import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { KnownKanaIntro, KnownKanaSaveBar } from './KnownKanaEditControls'
import { t } from '@/lib/constants/strings'

describe('KnownKanaIntro', () => {
  it('renders the note and one chip per row (16)', () => {
    render(<KnownKanaIntro selected={new Set()} isSelectable={() => true} onToggleRow={vi.fn()} />)
    expect(screen.getByText('já sabe')).toBeInTheDocument()
    expect(screen.getAllByRole('button')).toHaveLength(16)
    expect(screen.getByRole('button', { name: 'ぱ行' })).toBeInTheDocument()
  })

  it('tapping a row selects only its selectable kana; tapping again clears them', () => {
    const onToggleRow = vi.fn()
    const isSelectable = (c: string) => c !== 'あ' // あ is already Revisando
    const { rerender } = render(
      <KnownKanaIntro selected={new Set()} isSelectable={isSelectable} onToggleRow={onToggleRow} />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'あ行' }))
    expect(onToggleRow).toHaveBeenLastCalledWith(['い', 'う', 'え', 'お'], true)

    rerender(
      <KnownKanaIntro
        selected={new Set(['い', 'う', 'え', 'お'])}
        isSelectable={isSelectable}
        onToggleRow={onToggleRow}
      />,
    )
    expect(screen.getByRole('button', { name: 'あ行' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'あ行' }))
    expect(onToggleRow).toHaveBeenLastCalledWith(['い', 'う', 'え', 'お'], false)
  })

  it('disables a row chip with nothing selectable', () => {
    render(<KnownKanaIntro selected={new Set()} isSelectable={() => false} onToggleRow={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'か行' })).toBeDisabled()
  })
})

describe('KnownKanaSaveBar', () => {
  it('disables Salvar with nothing selected and shows the count otherwise', () => {
    const { rerender } = render(
      <KnownKanaSaveBar count={0} saving={false} onCancel={vi.fn()} onSave={vi.fn()} />,
    )
    expect(screen.getByRole('button', { name: t.knownKana.save })).toBeDisabled()

    const onSave = vi.fn()
    const onCancel = vi.fn()
    rerender(<KnownKanaSaveBar count={3} saving={false} onCancel={onCancel} onSave={onSave} />)
    fireEvent.click(screen.getByRole('button', { name: 'Salvar (3)' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(onSave).toHaveBeenCalledTimes(1)
    expect(onCancel).toHaveBeenCalledTimes(1)
  })
})
