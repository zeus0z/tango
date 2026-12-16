import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { CharacterDetailDialog } from './CharacterDetailDialog'
import type { ProgressRow } from '../services/progress.service'
import { t } from '@/lib/constants/strings'

// The dialog imports the known-kana service, which pulls in the real Supabase
// client; CI has no VITE_SUPABASE_URL, so stub it out.
vi.mock('@/lib/supabase', async () => {
  const { createSupabaseMock } = await import('@/test/supabase-mock')
  return { supabase: createSupabaseMock({}) }
})

const row = (over: Partial<ProgressRow> = {}): ProgressRow => ({
  character: 'ぬ',
  romaji: 'nu',
  group_name: 'n-group',
  genki_order: 23,
  card_id: 'c1',
  state: 'Review',
  stability: 14,
  due: new Date(Date.now() + 9 * 86_400_000).toISOString(),
  reps: 1,
  lapses: 0,
  last_review: new Date().toISOString(),
  source: 'known',
  ...over,
})

describe('CharacterDetailDialog — já sei', () => {
  it('offers "Já sei este" for an unseen kana and calls back', () => {
    const onMarkKnown = vi.fn()
    render(
      <CharacterDetailDialog
        character="ぬ"
        progressRow={undefined}
        mastery="Unseen"
        onMarkKnown={onMarkKnown}
        onClose={vi.fn()}
      />,
    )
    expect(screen.getByText(t.characterDetail.notStudiedYet)).toBeInTheDocument()
    expect(screen.getByText(t.knownKana.knowThisHint)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: t.knownKana.knowThis }))
    expect(onMarkKnown).toHaveBeenCalledTimes(1)
  })

  it('shows next review + stability, hides fake stats, and offers Desfazer for a known, unreviewed kana', () => {
    const onUndoKnown = vi.fn()
    render(
      <CharacterDetailDialog
        character="ぬ"
        progressRow={row()}
        mastery="Review"
        onUndoKnown={onUndoKnown}
        onClose={vi.fn()}
      />,
    )
    expect(screen.getByText(t.characterDetail.nextReview)).toBeInTheDocument()
    expect(screen.getByText(t.characterDetail.stability)).toBeInTheDocument()
    expect(screen.getByText('14.0d')).toBeInTheDocument()
    expect(screen.queryByText(t.characterDetail.accuracy)).not.toBeInTheDocument()
    expect(screen.queryByText('100%')).not.toBeInTheDocument()
    expect(screen.getByText(t.knownKana.markedNote)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: t.knownKana.knowThis })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: t.knownKana.undo }))
    expect(onUndoKnown).toHaveBeenCalledTimes(1)
  })

  it('shows the normal stats and no Desfazer once a known kana was really reviewed', () => {
    render(
      <CharacterDetailDialog
        character="ぬ"
        progressRow={row({ reps: 4 })}
        mastery="Review"
        onUndoKnown={vi.fn()}
        onClose={vi.fn()}
      />,
    )
    expect(screen.getByText(t.characterDetail.accuracy)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: t.knownKana.undo })).not.toBeInTheDocument()
  })

  it('keeps normal learned kana unchanged (stats, no já sei controls)', () => {
    render(
      <CharacterDetailDialog
        character="あ"
        progressRow={row({ source: 'learned', reps: 5, character: 'あ', romaji: 'a' })}
        mastery="Review"
        onMarkKnown={vi.fn()}
        onUndoKnown={vi.fn()}
        onClose={vi.fn()}
      />,
    )
    expect(screen.getByText(t.characterDetail.accuracy)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: t.knownKana.knowThis })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: t.knownKana.undo })).not.toBeInTheDocument()
  })
})
