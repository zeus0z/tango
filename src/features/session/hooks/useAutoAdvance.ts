/**
 * useAutoAdvance — fires `onAdvance` once, `delayMs` after `active` becomes true.
 *
 * Used after a CORRECT quiz answer so the green feedback is visible for a
 * moment and the user doesn't have to tap "Próximo". The timer is cleared when
 * `active` turns false (card changed, wrong answer, manual tap advanced first)
 * and on unmount, so it can never fire twice or after leaving the screen.
 */

import { useEffect, useRef } from 'react'

/** How long the correct-answer feedback stays before auto-advancing. */
// The answer clip starts at the tap, before this timer starts, and every clip is
// under 0.85 s, so keep this above 850 to never cut it off.
export const AUTO_ADVANCE_DELAY_MS = 900

export function useAutoAdvance(
  active: boolean,
  onAdvance: () => void,
  delayMs: number = AUTO_ADVANCE_DELAY_MS,
): void {
  const callbackRef = useRef(onAdvance)
  useEffect(() => {
    callbackRef.current = onAdvance
  })

  useEffect(() => {
    if (!active) return
    const id = setTimeout(() => callbackRef.current(), delayMs)
    return () => clearTimeout(id)
  }, [active, delayMs])
}
