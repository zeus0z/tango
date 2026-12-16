/**
 * SessionModeSelector — two buttons that start a study session.
 *
 * Mode handoff contract: React Router location state.
 * On tap, navigates to '/session' with { state: { mode: SessionMode } }.
 * PER-14 (study session) should read `location.state?.mode` on mount to
 * initialise the session queue. This is preferred over the Zustand slot
 * because it's a one-shot intent that disappears after the session starts,
 * keeping Zustand for persistent/shared state only.
 *
 * Modes (per docs/FEATURES.md §3):
 *   learn        — 5 new cards, teaching only
 *   review-all   — every card due today (full FSRS history)
 */

import { useNavigate } from 'react-router-dom'
import type { SessionMode } from '@/types'
import { cn } from '@/lib/utils'
import { t } from '@/lib/constants/strings'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface ModeConfig {
  mode: SessionMode
  emoji: string
  label: string
  description: string
  colourClass: string
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const MODES: ModeConfig[] = [
  {
    mode: 'learn',
    emoji: '🌱',
    label: t.sessionMode.learnLabel,
    description: t.sessionMode.learnDescription,
    colourClass:
      'bg-cta-learn border-cta-learn-border text-cta-learn-foreground',
  },
  {
    mode: 'review-all',
    emoji: '📚',
    label: t.sessionMode.reviewAllLabel,
    description: t.sessionMode.reviewAllDescription,
    colourClass:
      'bg-cta-review border-cta-review-border text-cta-review-foreground active:brightness-95',
  },
]

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function SessionModeSelector() {
  const navigate = useNavigate()

  function handleSelect(mode: SessionMode) {
    // Handoff: React Router location state (see module docstring)
    navigate('/session', { state: { mode } })
  }

  return (
    <div className="space-y-3">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        {t.sessionMode.heading}
      </h2>

      <div className="flex flex-col gap-2.5">
        {MODES.map(({ mode, emoji, label, description, colourClass }) => (
          <div key={mode} className="flex flex-col gap-1">
            <button
              type="button"
              onClick={() => handleSelect(mode)}
              className={cn(
                'flex min-h-[56px] w-full items-center gap-3 rounded-xl border px-4 py-3 text-left',
                'relative overflow-hidden transition-colors duration-100',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                colourClass,
              )}
            >
              {mode === 'learn' && (
                // Brand-gradient layer (opacity 0 on themes without one); scrimmed so
                // white text stays >= 4.5:1 on every stop.
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-[inherit] bg-brand-gradient-cta opacity-[var(--cta-learn-gradient)]"
                />
              )}
              <span className="relative text-2xl" aria-hidden="true">
                {emoji}
              </span>
              <div className="relative">
                <p className="text-sm font-semibold leading-tight">{label}</p>
                {/* Learn: fully opaque when the gradient layer is on (cta-learn-gradient = 1), so text keeps >= 4.5:1. */}
                <p
                  className={cn(
                    'text-xs',
                    mode === 'learn' ? 'opacity-[calc(0.7_+_0.3_*_var(--cta-learn-gradient))]' : 'opacity-70',
                  )}
                >
                  {description}
                </p>
              </div>
            </button>

            {/* Daily spaced repetition is the primary path to fluency. */}
            {mode === 'learn' && (
              <p className="px-1 text-xs font-medium text-cta-learn-tip">
                {t.sessionMode.learnTip}
              </p>
            )}
          </div>
        ))}

        {/* Infinite Review — optional practice; opens a setup screen first. */}
        <button
          type="button"
          onClick={() => navigate('/infinite-review')}
          className={cn(
            'mt-1 flex min-h-[56px] w-full items-center gap-3 rounded-xl border px-4 py-3 text-left',
            'transition-colors duration-100',
            'bg-cta-infinite border-cta-infinite-border text-cta-infinite-foreground active:brightness-95',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
          )}
        >
          <span className="text-2xl" aria-hidden="true">
            ♾️
          </span>
          <div>
            <p className="text-sm font-semibold leading-tight">{t.sessionMode.infiniteLabel}</p>
            <p className="text-xs opacity-70">{t.sessionMode.infiniteDescription}</p>
          </div>
        </button>
      </div>
    </div>
  )
}

export default SessionModeSelector
