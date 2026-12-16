/**
 * AlphabetProgressMap — shared reusable component.
 *
 * Renders all 71 hiragana (46 base + dakuten/handakuten) in Genki order as a
 * colour-coded grid. Used on:
 *   - /home  (size="sm", non-interactive)
 *   - /progress (size="lg", onCellPress wired, optional edit mode)
 *
 * Props:
 *   progress     — Record<character, MasteryState>. Characters absent from
 *                  this map render as 'Unseen' (grey).
 *   size         — 'sm' | 'md' | 'lg'. Controls cell dimensions.
 *   onCellPress  — optional tap handler. When undefined the grid is display-only.
 *   edit         — optional selection mode ("Marcar os que já sei"). While set,
 *                  tapping toggles selectable cells instead of calling onCellPress;
 *                  non-selectable cells are dimmed and disabled; selected cells
 *                  render as 'Review' with a check badge.
 *
 * Mastery colours (per docs/UI.md):
 *   Unseen   → bg-status-unseen
 *   Learning → bg-status-learning
 *   Review   → bg-status-reviewing
 *   Mastered → bg-status-mastered
 * (theme tokens; each stage has a matching -foreground for the kana text)
 */

import { Check } from 'lucide-react'
import { HIRAGANA } from '@/lib/constants/hiragana'
import type { MasteryState } from '@/types'
import { cn } from '@/lib/utils'
import { t } from '@/lib/constants/strings'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface AlphabetMapEditProps {
  /** Characters currently selected (pending, not saved yet). */
  selected: ReadonlySet<string>
  /** Whether a character can be selected (Unseen / Learning only). */
  isSelectable: (character: string) => boolean
  onToggle: (character: string) => void
}

export interface AlphabetProgressMapProps {
  /** Character → mastery state. Missing characters default to 'Unseen'. */
  progress: Record<string, MasteryState>
  /** Visual size of each cell. Defaults to 'md'. */
  size?: 'sm' | 'md' | 'lg'
  /** Optional tap handler — wires up interactive mode (used by A6 Progress). */
  onCellPress?: (character: string) => void
  /** Selection mode for marking known kana. Takes over taps while set. */
  edit?: AlphabetMapEditProps
}

// ---------------------------------------------------------------------------
// Colour mapping
// ---------------------------------------------------------------------------

const MASTERY_COLOURS: Record<MasteryState, string> = {
  Unseen: 'bg-status-unseen text-status-unseen-foreground border border-border-strong/40',
  Learning: 'bg-status-learning text-status-learning-foreground',
  Review: 'bg-status-reviewing text-status-reviewing-foreground',
  Mastered: 'bg-status-mastered text-status-mastered-foreground',
}

// ---------------------------------------------------------------------------
// Cell size classes
// ---------------------------------------------------------------------------

const CELL_SIZES: Record<NonNullable<AlphabetProgressMapProps['size']>, string> = {
  sm: 'h-9 w-9 text-base',   // ~36px — compact for home screen
  md: 'h-11 w-11 text-lg',   // ~44px — default
  lg: 'h-14 w-14 text-2xl',  // ~56px — progress page
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function AlphabetProgressMap({
  progress,
  size = 'md',
  onCellPress,
  edit,
}: AlphabetProgressMapProps) {
  const cellSize = CELL_SIZES[size]
  const isInteractive = !!onCellPress || !!edit

  return (
    <div
      role="grid"
      aria-label={t.alphabet.progressMapAriaLabel}
      className="flex flex-wrap justify-center gap-1.5"
    >
      {HIRAGANA.map(({ character, romaji }) => {
        const mastery: MasteryState = progress[character] ?? 'Unseen'
        const selectable = edit ? edit.isSelectable(character) : true
        const isSelected = !!edit && selectable && edit.selected.has(character)
        // A pending selection previews as 'Revisando', exactly what saving produces.
        const shownMastery: MasteryState = isSelected ? 'Review' : mastery
        const colourClass = MASTERY_COLOURS[shownMastery]
        const disabled = !isInteractive || (!!edit && !selectable)

        const label = t.alphabet.cellAriaLabel(character, romaji, t.mastery[shownMastery])

        return (
          <button
            key={character}
            type="button"
            role="gridcell"
            aria-label={isSelected ? `${label}, ${t.knownKana.selectedAriaLabel}` : label}
            aria-pressed={edit ? isSelected : undefined}
            disabled={disabled}
            onClick={
              // Non-selectable kana are `disabled`, so the handler only runs for selectable ones.
              edit
                ? () => edit.onToggle(character)
                : onCellPress
                  ? () => onCellPress(character)
                  : undefined
            }
            className={cn(
              'relative flex items-center justify-center rounded-lg font-ja font-medium',
              'transition-colors duration-150',
              cellSize,
              colourClass,
              isInteractive
                ? 'cursor-pointer active:scale-95 active:brightness-90'
                : 'cursor-default',
              // Edit mode: kana that cannot be selected are dimmed (still readable).
              !!edit && !selectable && 'cursor-default opacity-45 disabled:opacity-45',
              // Disable default button outline when non-interactive
              !isInteractive && 'outline-none focus:outline-none',
            )}
          >
            <span lang="ja">{character}</span>
            {isSelected && (
              <span
                aria-hidden="true"
                className="absolute -right-[5px] -top-[5px] flex h-[18px] w-[18px] items-center justify-center rounded-full border-2 border-background bg-success text-success-foreground"
              >
                <Check className="h-2.5 w-2.5" strokeWidth={4} />
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

export default AlphabetProgressMap
