/**
 * RatingButtons — Hard / Good / Easy rating buttons shown after a correct answer.
 *
 * All three buttons are equal width (flex-1) and equal height (≥56px).
 * Colors follow FSRS semantic intuition: red → Hard, amber → Good, green → Easy.
 */

import type { UIRating } from '@/lib/fsrs'
import { cn } from '@/lib/utils'
import { t } from '@/lib/constants/strings'

interface RatingButtonsProps {
  onRate: (rating: UIRating) => void
  disabled?: boolean
}

export function RatingButtons({ onRate, disabled = false }: RatingButtonsProps) {
  return (
    <div className="w-full flex gap-2 px-1 mt-4">
      {/* Hard */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => onRate('Hard')}
        className={cn(
          'flex-1 min-h-[56px] rounded-2xl font-semibold text-sm',
          'bg-rating-hard text-rating-hard-foreground border border-rating-hard-foreground/25',
          'active:opacity-80 active:scale-95 transition-transform duration-75',
          'disabled:opacity-50 disabled:pointer-events-none',
        )}
      >
        {t.rating.hard}
      </button>

      {/* Good */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => onRate('Good')}
        className={cn(
          'flex-1 min-h-[56px] rounded-2xl font-semibold text-sm',
          'bg-rating-good text-rating-good-foreground border border-rating-good-foreground/25',
          'active:opacity-80 active:scale-95 transition-transform duration-75',
          'disabled:opacity-50 disabled:pointer-events-none',
        )}
      >
        {t.rating.good}
      </button>

      {/* Easy */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => onRate('Easy')}
        className={cn(
          'flex-1 min-h-[56px] rounded-2xl font-semibold text-sm',
          'bg-rating-easy text-rating-easy-foreground border border-rating-easy-foreground/25',
          'active:opacity-80 active:scale-95 transition-transform duration-75',
          'disabled:opacity-50 disabled:pointer-events-none',
        )}
      >
        {t.rating.easy}
      </button>
    </div>
  )
}
