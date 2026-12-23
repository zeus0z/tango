/** The round "play pronunciation" button in the top-right corner of a card face. */

import type { MouseEvent } from 'react'
import { Volume2 } from 'lucide-react'
import type { Card } from '@/types'
import { playKana } from '../utils/speak'
import { t } from '@/lib/constants/strings'

export function SpeakerButton({ card }: { card: Card }) {
  function handleClick(e: MouseEvent) {
    // A tappable card must not react to its own speaker button.
    e.stopPropagation()
    playKana(card.character, card.romaji)
  }

  return (
    <button
      type="button"
      aria-label={t.common.playPronunciation}
      onClick={handleClick}
      className="absolute top-3 right-3 flex items-center justify-center w-12 h-12 rounded-full text-muted-foreground [@media(hover:hover)]:hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-transform duration-75 active:scale-90 cursor-pointer"
    >
      <Volume2 size={22} />
    </button>
  )
}
