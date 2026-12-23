/**
 * CardTypeB — Sound → Symbol (6 Options)
 *
 * Card face: shows the romaji sound (e.g. "ka").
 * Below it 6 tappable hiragana tiles are shown immediately (no tap-to-reveal) —
 * one correct, five distractors from the F6 distractor helper (same phonetic
 * family preferred).
 *
 * Tapping a tile plays the correct kana's clip (unless "Sons" is off). After a
 * wrong tap the tapped tile turns red and the correct one green, with a check mark.
 *
 * PRESENTATIONAL: receives a Card + callbacks, no data fetching, no FSRS.
 */

import { useState } from 'react'
import { motion } from 'framer-motion'
import { Volume2 } from 'lucide-react'
import type { Card } from '@/types'
import { Button } from '@/components/ui/button'
import { SHOW_MNEMONICS } from '@/lib/constants/features'
import { getDistractors } from '@/lib/constants/distractors'
import { HIRAGANA } from '@/lib/constants/hiragana'
import { AnswerFeedback, type FeedbackState } from './AnswerFeedback'
import { CorrectMark } from './CorrectMark'
import { MnemonicViewer } from './MnemonicViewer'
import { cn } from '@/lib/utils'
import { playAnswerKana, playKana } from '../utils/speak'
import { t } from '@/lib/constants/strings'

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface CardTypeBProps {
  /** The flashcard data (character = correct answer, romaji = prompt). */
  card: Card
  /**
   * Called when the user taps a hiragana tile.
   * `correct` is true when the tapped character matches card.character.
   */
  onAnswer: (correct: boolean) => void
  /**
   * Only used when SHOW_MNEMONICS is on (src/lib/constants/features.ts; currently off).
   * When true (default): mnemonic sits behind a "Ver mnemônico" button.
   * When false: mnemonic is shown by default with no button.
   */
  mnemonicHidden?: boolean
}

// ---------------------------------------------------------------------------
// Option tile
// ---------------------------------------------------------------------------

interface OptionTileProps {
  character: string
  feedback: FeedbackState
  disabled: boolean
  onAnimationComplete: () => void
  onClick: () => void
}

function OptionTile({
  character,
  feedback,
  disabled,
  onAnimationComplete,
  onClick,
}: OptionTileProps) {
  return (
    <AnswerFeedback
      feedback={feedback}
      onAnimationComplete={onAnimationComplete}
      className={cn(
        'rounded-2xl shadow-sm border-2 border-border-strong',
        'bg-card',
        'flex items-center justify-center',
        'min-h-[60px]',
        'tall:min-h-[72px]',
        !disabled &&
          'cursor-pointer transition-colors duration-75 [@media(hover:hover)]:hover:border-primary [@media(hover:hover)]:hover:bg-primary/5 active:scale-95 active:border-primary active:bg-primary/10',
        disabled && 'pointer-events-none',
      )}
    >
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        className="relative w-full h-full flex items-center justify-center rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        <span
          lang="ja"
          className="font-ja text-4xl text-foreground select-none"
        >
          {character}
        </span>
        {feedback === 'correct' && <CorrectMark size="md" />}
      </button>
    </AnswerFeedback>
  )
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function CardTypeB({ card, onAnswer, mnemonicHidden = true }: CardTypeBProps) {
  /** The tapped character; null until answered. All tile feedback derives from it. */
  const [selected, setSelected] = useState<string | null>(null)
  const answered = selected !== null
  const [mnemonicOpen, setMnemonicOpen] = useState(false)

  // Build the 6-option set: correct + 5 distractors, shuffled.
  // `useState` lazy initializer (not `useMemo`) — Math.random() is impure and
  // can't run during a render the Compiler might re-execute, but a lazy
  // initializer is guaranteed to run exactly once per mount. Every caller
  // keys this component per-card, so a fresh mount = a fresh card shown,
  // which is exactly when we want a fresh shuffle.
  const [options] = useState(() => {
    // Find the matching HiraganaChar for the target
    const target = HIRAGANA.find((h) => h.character === card.character)
    if (!target) {
      // Fallback: just show the correct answer alone (shouldn't happen with valid data)
      return [card.character]
    }

    const distractors = getDistractors(target, 5)
    const all = [card.character, ...distractors.map((d) => d.character)]

    // Fisher–Yates shuffle, freshly randomized on every mount — so the same
    // card doesn't always lay out identically (which would let users memorize
    // tile position instead of recognizing the character).
    const shuffled = all.slice()
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
    }
    return shuffled
  })

  function handleTap(character: string) {
    if (answered) return

    playAnswerKana(card.character, card.romaji)
    setSelected(character)
  }

  function feedbackFor(character: string): FeedbackState {
    if (selected === null) return 'idle'
    if (character === card.character) return 'correct'
    return character === selected ? 'wrong' : 'idle'
  }

  function handleAnimationComplete(character: string) {
    // Only the tapped tile reports: after a wrong tap the correct tile animates too.
    if (character === selected) {
      // Feedback colors intentionally stay — the session view controls
      // when this card unmounts (after an explicit "Next" tap).
      onAnswer(character === card.character)
    }
  }

  return (
    <div className="flex flex-1 min-h-min flex-col items-center w-full gap-3 tall:gap-6">
      {/* ── Card face — romaji prompt ──────────────────────────────────────── */}
      <div
        className={cn(
          'relative w-full rounded-3xl shadow-md border-2 border-border-strong',
          'bg-card-bg',
          'flex flex-1 min-h-[6rem] max-h-[20rem] flex-col items-center justify-center',
          'py-4 px-4',
        )}
      >
        {/* Speaker button — top-right */}
        <button
          type="button"
          aria-label={t.common.playPronunciation}
          onClick={() => playKana(card.character, card.romaji)}
          className={cn(
            'absolute top-3 right-3',
            'flex items-center justify-center',
            'w-12 h-12 rounded-full',
            'text-muted-foreground [@media(hover:hover)]:hover:text-foreground',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            'transition-transform duration-75 active:scale-90',
          )}
        >
          <Volume2 size={22} />
        </button>

        <p className="text-[length:clamp(2.25rem,9dvh,3.5rem)] leading-none font-bold text-foreground tracking-wide select-none">
          {card.romaji}
        </p>

      </div>

      {/* ── 6 hiragana options (always shown — no tap-to-reveal) ──────────── */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="w-full shrink-0 grid grid-cols-3 gap-2 tall:gap-3"
      >
        {options.map((character) => (
          <OptionTile
            key={character}
            character={character}
            feedback={feedbackFor(character)}
            disabled={answered}
            onClick={() => handleTap(character)}
            onAnimationComplete={() => handleAnimationComplete(character)}
          />
        ))}
      </motion.div>

      {/* ── Mnemonic affordance (gated by SHOW_MNEMONICS; temporarily off) ── */}
      {SHOW_MNEMONICS && card.mnemonics_pt && card.mnemonics_pt.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="w-full flex flex-col items-start gap-2"
        >
          {mnemonicHidden ? (
            <>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setMnemonicOpen((prev) => !prev)}
              >
                {t.common.showMnemonic}
              </Button>
              {mnemonicOpen && (
                <MnemonicViewer
                  mnemonics={card.mnemonics_pt}
                  textClassName="text-muted-foreground px-1"
                />
              )}
            </>
          ) : (
            <MnemonicViewer
              mnemonics={card.mnemonics_pt}
              textClassName="text-muted-foreground px-1"
            />
          )}
        </motion.div>
      )}
    </div>
  )
}
