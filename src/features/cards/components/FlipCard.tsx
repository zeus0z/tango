/**
 * FlipCard — the hard-mode review card: a prompt on the front, the answer on
 * the back. PRESENTATIONAL: no data fetching, no FSRS, no audio on reveal.
 *
 * The answer is not rendered until `revealed`. Each face rotates on its own
 * (no preserve-3d, which breaks hit testing).
 */

import { useEffect, useRef } from 'react'
import type { Card } from '@/types'
import { cn } from '@/lib/utils'
import { t } from '@/lib/constants/strings'
import { SpeakerButton } from './SpeakerButton'

export type ReviewDirection = 'kana-to-sound' | 'sound-to-kana'

interface FlipCardProps {
  card: Card
  direction: ReviewDirection
  revealed: boolean
  onReveal: () => void
  /** Prefix for the ids of the front prompt (`-prompt`) and hint (`-hint`). */
  id?: string
}

const FACE =
  'absolute inset-0 flex flex-col items-center justify-center gap-8 py-4 px-4 rounded-3xl shadow-md border-2 border-border-strong bg-card-bg [backface-visibility:hidden] [-webkit-backface-visibility:hidden] [transition:transform_.45s_cubic-bezier(.3,.7,.2,1)] motion-reduce:transition-none'

interface GlyphProps {
  text: string
  size: string
}

function Kana({ text, size, id }: GlyphProps & { id?: string }) {
  return (
    <p id={id} lang="ja" className={cn('font-ja text-foreground leading-none select-none', size)}>
      {text}
    </p>
  )
}

function Romaji({ text, size, id }: GlyphProps & { id?: string }) {
  return (
    <p id={id} className={cn('leading-none font-bold text-foreground tracking-wide select-none', size)}>
      {text}
    </p>
  )
}

export function FlipCard({ card, direction, revealed, onReveal, id }: FlipCardProps) {
  const backRef = useRef<HTMLDivElement>(null)
  const fromSound = direction === 'sound-to-kana'
  const promptId = id && `${id}-prompt`

  // Move focus to the answer so it is read out (and a held Enter cannot rate).
  useEffect(() => {
    if (revealed) backRef.current?.focus({ preventScroll: true })
  }, [revealed])

  return (
    <div
      onClick={revealed ? undefined : onReveal}
      data-testid="flip-card"
      data-direction={direction}
      className={cn('relative w-full flex-1 min-h-[15rem] [perspective:1200px]', !revealed && 'cursor-pointer')}
    >
      <div
        data-testid="flip-front"
        inert={revealed}
        className={cn(FACE, revealed ? 'pointer-events-none [transform:rotateY(180deg)]' : '[transform:rotateY(0deg)]')}
      >
        {fromSound && <SpeakerButton card={card} />}
        {fromSound ? (
          <Romaji id={promptId} text={card.romaji} size="text-[length:3.5rem]" />
        ) : (
          <Kana id={promptId} text={card.character} size="text-[length:6rem]" />
        )}
        <div id={id && `${id}-hint`} className="text-center">
          <p className="text-base font-medium text-foreground">
            {fromSound ? t.hardReview.soundPromptTitle : t.hardReview.kanaPromptTitle}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {fromSound ? t.hardReview.soundPromptHint : t.hardReview.kanaPromptHint}
          </p>
        </div>
      </div>

      <div
        ref={backRef}
        data-testid="flip-back"
        inert={!revealed}
        {...(revealed && {
          role: 'group',
          tabIndex: -1,
          'aria-label': t.hardReview.answerLabel(card.character, card.romaji),
        })}
        className={cn(FACE, 'focus:outline-none', revealed ? '[transform:rotateY(0deg)]' : 'pointer-events-none [transform:rotateY(-180deg)]')}
      >
        {revealed && (
          <>
            <SpeakerButton card={card} />
            <Kana text={card.character} size={fromSound ? 'text-[length:8rem]' : 'text-[length:6rem]'} />
            <Romaji text={card.romaji} size={fromSound ? 'text-4xl' : 'text-[length:3.5rem]'} />
          </>
        )}
      </div>
    </div>
  )
}
