/**
 * RomajiGrid — the full romaji sound chart displayed on the back of a Type A card.
 *
 * Layout matches docs/sounds_options.jpeg EXACTLY:
 *  - 10 columns: A / K / S / T / N / H / M / Y / R / W  (col indices 0-9)
 *  - 5 vowel rows: a / i / u / e / o
 *  - 1 special bottom row: lone N (col 0), empty cols 1-9
 *
 * Gaps (empty cells) per the screenshot:
 *  - Row i (index 1): Y col (7) empty, W col (9) empty
 *  - Row u (index 2): W col (9) empty
 *  - Row e (index 3): Y col (7) empty, W col (9) empty
 *
 * Interaction model (instant-answer):
 *  - Tapping a cell IS the answer — no confirm step. `onSelect` fires synchronously
 *    inside that first tap.
 *  - Correct tap → cell flashes green, then onAnswer(true) fires after ~600ms.
 *  - Wrong tap → tapped cell flashes red, correct cell flashes green
 *    simultaneously, then onAnswer(false) fires after ~600ms.
 *  - The green cell also carries a check mark (CorrectMark).
 *  - A correct sound that is not on the chart (dakuten/handakuten, e.g. "ga") is
 *    shown after the answer as a non-interactive green cell in the bottom row.
 *  - Colors stay on screen (don't revert) — the session view controls when
 *    this card unmounts, after an explicit "Next" tap.
 */

import { useState, useCallback } from 'react'
import { cn } from '@/lib/utils'
import { CorrectMark } from './CorrectMark'

// ---------------------------------------------------------------------------
// Grid data
// ---------------------------------------------------------------------------

/** null = empty cell (gap in the chart) */
type Cell = string | null

/** Each row is exactly 10 cells (one per consonant column). */
const VOWEL_ROWS: Cell[][] = [
  // col: A      K      S      T      N      H      M      Y      R      W
  ['a',   'ka',  'sa',  'ta',  'na',  'ha',  'ma',  'ya',  'ra',  'wa'],  // a-row
  ['i',   'ki',  'shi', 'chi', 'ni',  'hi',  'mi',  null,  'ri',  null],  // i-row
  ['u',   'ku',  'su',  'tsu', 'nu',  'fu',  'mu',  'yu',  'ru',  null],  // u-row
  ['e',   'ke',  'se',  'te',  'ne',  'he',  'me',  null,  're',  null],  // e-row
  ['o',   'ko',  'so',  'to',  'no',  'ho',  'mo',  'yo',  'ro',  'wo'],  // o-row
]

// ---------------------------------------------------------------------------
// Flash state per cell
// ---------------------------------------------------------------------------

type CellFlash = 'idle' | 'correct' | 'wrong'

const CELL_CLASS = cn(
  'relative flex items-center justify-center',
  'min-h-[42px] tall:min-h-[48px] w-full rounded-lg',
  'text-sm font-medium select-none',
)

const CORRECT_CLASS = 'border-2 border-success-border bg-success/25 text-foreground'

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

interface GridKeyProps {
  label: string
  flash: CellFlash
  disabled: boolean
  onClick: () => void
}

function GridKey({ label, flash, disabled, onClick }: GridKeyProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        // Base layout + keyboard focus ring
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        CELL_CLASS,
        // Colour transitions
        'transition-colors duration-150',
        // Default colours
        flash === 'idle' && 'border border-border-strong bg-card text-foreground',
        // Flash states
        flash === 'correct' && CORRECT_CLASS,
        flash === 'wrong'   && 'border-2 border-danger-border bg-danger/25 text-foreground',
        // Active tap feedback (only when idle and interactive)
        flash === 'idle' && !disabled && '[@media(hover:hover)]:hover:border-primary [@media(hover:hover)]:hover:bg-primary/5 active:scale-95 active:border-primary active:bg-primary/10 transition-transform duration-75',
        // Disabled / no interaction after answer
        disabled && 'pointer-events-none',
      )}
    >
      {label}
      {flash === 'correct' && <CorrectMark size="sm" />}
    </button>
  )
}

// ---------------------------------------------------------------------------
// Public component
// ---------------------------------------------------------------------------

interface RomajiGridProps {
  /** The correct romaji for this card — used to evaluate taps instantly. */
  correctRomaji: string
  /** Called with true/false after the flash animation completes (~600ms). */
  onAnswer: (correct: boolean) => void
  /** Called synchronously inside the first tap (e.g. to start audio). */
  onSelect?: () => void
}

export function RomajiGrid({ correctRomaji, onAnswer, onSelect }: RomajiGridProps) {
  /** Map from romaji → flash state. Empty = all idle. */
  const [flashes, setFlashes] = useState<Record<string, CellFlash>>({})
  const [answered, setAnswered] = useState(false)

  const handleTap = useCallback(
    (romaji: string) => {
      if (answered) return

      const correct = romaji === correctRomaji
      setAnswered(true)
      onSelect?.()

      if (correct) {
        setFlashes({ [romaji]: 'correct' })
      } else {
        setFlashes({ [romaji]: 'wrong', [correctRomaji]: 'correct' })
      }

      // Fire onAnswer after the flash animation (~600ms); colors stay put —
      // the session view controls when this card unmounts (after "Next").
      setTimeout(() => {
        onAnswer(correct)
      }, 600)
    },
    [answered, correctRomaji, onAnswer, onSelect],
  )

  const isOnChart = correctRomaji === 'n' || VOWEL_ROWS.some((row) => row.includes(correctRomaji))
  const showOffChartAnswer = answered && !isOnChart

  return (
    <div className="w-full grid grid-cols-10 gap-1 px-1">
      {/* ── vowel rows ─────────────────────────────────────────────────────── */}
      {VOWEL_ROWS.map((row, rowIdx) =>
        row.map((cell, colIdx) => {
          if (cell === null) {
            // Empty gap — invisible placeholder preserving grid structure
            return <div key={`empty-${rowIdx}-${colIdx}`} className="min-h-[42px] tall:min-h-[48px]" />
          }
          return (
            <GridKey
              key={cell}
              label={cell}
              flash={flashes[cell] ?? 'idle'}
              disabled={answered}
              onClick={() => handleTap(cell)}
            />
          )
        }),
      )}

      {/* ── special bottom row ─────────────────────────────────────────────── */}
      {/* Lone N — col 0 */}
      <GridKey
        label="n"
        flash={flashes['n'] ?? 'idle'}
        disabled={answered}
        onClick={() => handleTap('n')}
      />

      {/* Empty spacers — cols 1-9; the second one holds an off-chart correct answer */}
      {Array.from({ length: 9 }).map((_, i) =>
        i === 1 && showOffChartAnswer ? (
          <div key={`spacer-${i}`} className={cn(CELL_CLASS, CORRECT_CLASS)}>
            {correctRomaji}
            <CorrectMark size="sm" />
          </div>
        ) : (
          <div key={`spacer-${i}`} className="min-h-[42px] tall:min-h-[48px]" />
        ),
      )}
    </div>
  )
}
