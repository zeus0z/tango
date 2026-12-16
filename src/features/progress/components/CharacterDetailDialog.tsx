/**
 * CharacterDetailDialog — shows mastery details for a single hiragana character.
 *
 * Opened when the user taps a cell in the AlphabetProgressMap on /progress.
 * Shows:
 *   - The character (large, lang="ja")
 *   - Romaji + Genki order + group name
 *   - Current mastery state (coloured pill)
 *   - Next review date (relative)
 *   - Reps + lapses + accuracy (from review_logs if available)
 *   - "Not seen yet" state for unseen cards
 *   - "Já sei este" (unseen) / "Desfazer" (known, never reviewed). A known kana that was
 *     never reviewed hides reps/errors/accuracy and shows next review + stability instead.
 */

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import type { MasteryState } from '@/types'
import { Button } from '@/components/ui/button'
import { Check } from 'lucide-react'
import type { ProgressRow } from '../services/progress.service'
import { isUndoableKnown } from '../services/knownKana.service'
import { cn } from '@/lib/utils'
import { t } from '@/lib/constants/strings'

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface CharacterDetailDialogProps {
  /** The selected character, or null when dialog is closed. */
  character: string | null
  /** Full progress row for the character, or undefined if not yet seen. */
  progressRow: ProgressRow | undefined
  /** Precomputed mastery state (from the map). */
  mastery: MasteryState
  /** Marks this (unseen) character as already known. Omit to hide the button. */
  onMarkKnown?: () => void
  /** Undoes a "já sei" mark. Only offered while the row is an unreviewed known row. */
  onUndoKnown?: () => void
  /** True while a mark/undo request is in flight (disables the buttons). */
  busy?: boolean
  /** Call to close the dialog. */
  onClose: () => void
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const MASTERY_PILL: Record<MasteryState, string> = {
  Unseen: 'bg-status-unseen text-status-unseen-foreground border border-border-strong/40',
  Learning: 'bg-status-learning text-status-learning-foreground',
  Review: 'bg-status-reviewing text-status-reviewing-foreground',
  Mastered: 'bg-status-mastered text-status-mastered-foreground',
}

function formatRelativeDate(isoDate: string): string {
  const now = Date.now()
  const due = new Date(isoDate).getTime()
  const diffMs = due - now
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24))

  if (diffDays === 0) return t.characterDetail.today
  if (diffDays === 1) return t.characterDetail.tomorrow
  if (diffDays === -1) return t.characterDetail.yesterday
  if (diffDays < 0) return t.characterDetail.daysOverdue(Math.abs(diffDays))
  if (diffDays < 7) return t.characterDetail.inDays(diffDays)
  if (diffDays < 14) return t.characterDetail.inOneWeek
  if (diffDays < 30) return t.characterDetail.inWeeks(Math.round(diffDays / 7))
  if (diffDays < 365) return t.characterDetail.inMonths(Math.round(diffDays / 30))
  return t.characterDetail.inYears(Math.round(diffDays / 365))
}

function formatAccuracy(correct: number, total: number): string {
  if (total === 0) return '—'
  return `${Math.round((correct / total) * 100)}%`
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function CharacterDetailDialog({
  character,
  progressRow,
  mastery,
  onMarkKnown,
  onUndoKnown,
  busy = false,
  onClose,
}: CharacterDetailDialogProps) {
  const isOpen = character !== null

  if (!isOpen) return null

  const isSeen = mastery !== 'Unseen'
  // Marked as "já sei" and never really reviewed: reps/lapses/accuracy would be fake.
  const isKnownUnreviewed = isUndoableKnown(progressRow)
  const accuracy = progressRow
    ? formatAccuracy(
        progressRow.reps - progressRow.lapses,
        progressRow.reps,
      )
    : '—'

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle asChild>
            {/* Large character display */}
            <div className="flex flex-col items-center gap-1 pb-1">
              <span
                lang="ja"
                className="font-ja text-8xl font-bold leading-none"
                aria-label={t.characterDetail.characterAriaLabel(character)}
              >
                {character}
              </span>
              {progressRow && (
                <span className="text-muted-foreground text-base font-normal">
                  {progressRow.romaji}
                </span>
              )}
            </div>
          </DialogTitle>
          <DialogDescription asChild>
            <div className="flex flex-col gap-3 pt-2 text-left">
              {/* Metadata row */}
              {progressRow && (
                <div className="flex flex-wrap gap-2 text-sm text-muted-foreground">
                  <span className="capitalize">{progressRow.group_name.replace('-group', ' group')}</span>
                  <span>·</span>
                  <span>Genki #{progressRow.genki_order}</span>
                </div>
              )}

              {/* Mastery pill */}
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-foreground">{t.characterDetail.masteryLabel}</span>
                <span
                  className={cn(
                    'rounded-full px-2.5 py-0.5 text-xs font-semibold',
                    MASTERY_PILL[mastery],
                  )}
                >
                  {t.mastery[mastery]}
                </span>
              </div>

              {isSeen && progressRow ? (
                <>
                  {/* Next review */}
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">{t.characterDetail.nextReview}</span>
                    <span className="font-medium text-foreground">
                      {formatRelativeDate(progressRow.due)}
                    </span>
                  </div>

                  {/* Stats grid — hidden for a known-but-never-reviewed kana (no fake 100%) */}
                  {!isKnownUnreviewed && (
                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-muted/50 p-3 text-center">
                    <div>
                      <p className="text-lg font-bold text-foreground">{progressRow.reps}</p>
                      <p className="text-xs text-muted-foreground">{t.characterDetail.reviews}</p>
                    </div>
                    <div>
                      <p className="text-lg font-bold text-foreground">{progressRow.lapses}</p>
                      <p className="text-xs text-muted-foreground">{t.characterDetail.lapses}</p>
                    </div>
                    <div>
                      <p className="text-lg font-bold text-foreground">{accuracy}</p>
                      <p className="text-xs text-muted-foreground">{t.characterDetail.accuracy}</p>
                    </div>
                  </div>
                  )}

                  {/* Stability */}
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">{t.characterDetail.stability}</span>
                    <span className="font-medium text-foreground">
                      {progressRow.stability.toFixed(1)}d
                    </span>
                  </div>

                  {isKnownUnreviewed && (
                    <div className="flex items-center gap-2 rounded-xl bg-accent px-3 py-2.5 text-[13px] text-accent-foreground">
                      <span
                        aria-hidden="true"
                        className="inline-flex h-4 w-4 flex-none items-center justify-center rounded-full bg-success text-success-foreground"
                      >
                        <Check className="h-2.5 w-2.5" strokeWidth={4} />
                      </span>
                      {t.knownKana.markedNote}
                    </div>
                  )}
                </>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {t.characterDetail.notStudiedYet}
                </p>
              )}
            </div>
          </DialogDescription>
        </DialogHeader>

        {/* "Já sei este": unseen kana can be marked as known right away. */}
        {!isSeen && onMarkKnown && (
          <div className="flex flex-col gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-[52px] w-full rounded-xl border-primary text-base font-semibold text-accent-foreground"
              disabled={busy}
              onClick={onMarkKnown}
            >
              {t.knownKana.knowThis}
            </Button>
            <p className="text-center text-xs text-muted-foreground">{t.knownKana.knowThisHint}</p>
          </div>
        )}

        {/* "Desfazer": only while it is still an unreviewed known row. */}
        {isKnownUnreviewed && onUndoKnown && (
          <Button
            type="button"
            variant="ghost"
            className="w-full text-muted-foreground"
            disabled={busy}
            onClick={onUndoKnown}
          >
            {t.knownKana.undo}
          </Button>
        )}
      </DialogContent>
    </Dialog>
  )
}
