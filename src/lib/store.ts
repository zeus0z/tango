/**
 * Global client-state store (Zustand).
 *
 * RULE: Only GLOBAL CLIENT state lives here — NOT server data.
 * Server data (cards, progress from Supabase) belongs in TanStack Query.
 *
 * Slots:
 * ─────────────────────────────────────────────────────────────────────────────
 * auth          — Supabase session. `useAuthListener` (src/features/auth/useAuth.ts)
 *                 calls `setAuthSession` inside its single `supabase.auth.onAuthStateChange`
 *                 subscription to populate `session` + `sessionResolved`.
 *                 ProtectedRoute reads both to gate access.
 *
 * sessionMode   — Which study mode the user picked on the home screen.
 * sessionQueue  — Ordered list of card IDs queued for the current session.
 *                 A4 (session feature) will populate this before navigating to
 *                 /session.
 *
 * dailyProgress — Lightweight counters shown on the home screen badge.
 *                 A4 updates these after each reviewed card.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { create } from 'zustand'
import { useShallow } from 'zustand/react/shallow'
import type { Session } from '@supabase/supabase-js'
import type { SessionMode } from '@/types'
import { getPersistedFontId, DEFAULT_FONT_ID } from '@/lib/fonts'
import { getPersistedThemeId, type ThemeId } from '@/lib/themes'
import { getPersistedSfxEnabled } from '@/lib/sfxSetting'
import { getPersistedEasyReview } from '@/lib/easyReviewSetting'
import { getPersistedVoice, type Voice } from '@/lib/voiceSetting'

// ---------------------------------------------------------------------------
// Store shape
// ---------------------------------------------------------------------------

interface AppStore {
  // ── Auth ──────────────────────────────────────────────────────────────────
  /** Current Supabase session — null means logged-out (or not yet resolved). */
  session: Session | null
  /**
   * True once the single onAuthStateChange listener (useAuthListener) has
   * fired at least once (INITIAL_SESSION, SIGNED_IN, or SIGNED_OUT).
   * ProtectedRoute uses this to distinguish "still loading" from "logged out".
   */
  sessionResolved: boolean
  /**
   * Called by useAuthListener inside supabase.auth.onAuthStateChange.
   * Example:
   *   supabase.auth.onAuthStateChange((_event, session) => setAuthSession(session))
   */
  setAuthSession: (session: Session | null) => void

  // ── Study session ─────────────────────────────────────────────────────────
  /** Mode selected by user on the home screen. */
  sessionMode: SessionMode | null
  /** Ordered card IDs to review in the current session. */
  sessionQueue: string[]
  /**
   * Set by A4 before navigating to /session.
   * Example:
   *   setStudySession('learn', newCardIds)
   *   navigate('/session')
   */
  setStudySession: (mode: SessionMode, queue: string[]) => void
  clearStudySession: () => void

  // ── Daily progress ────────────────────────────────────────────────────────
  /** Cards reviewed today (incremented by A4 after each review). */
  reviewedToday: number
  /** New cards introduced today. */
  learnedToday: number
  /** Increment reviewed count by n (default 1). */
  incrementReviewed: (n?: number) => void
  /** Increment learned count by n (default 1). */
  incrementLearned: (n?: number) => void
  /** Reset to zero (called at session start or midnight rollover). */
  resetDailyProgress: () => void

  // ── Japanese font preference ───────────────────────────────────────────
  /** Currently active font id (matches a FontOption.id from src/lib/fonts.ts). */
  fontId: string
  /** Set the active font id. Side effects (CSS var + localStorage) are handled
   *  by the caller via persistAndApply() from src/lib/fonts.ts. */
  setFontId: (id: string) => void

  // ── Color theme preference ─────────────────────────────────────────────
  /** Currently active theme id (matches a ThemeOption.id from src/lib/themes.ts). */
  themeId: ThemeId
  /** Set the active theme id. Side effects (CSS vars + localStorage) are
   *  handled by the caller via persistAndApplyTheme() from src/lib/themes.ts. */
  setThemeId: (id: ThemeId) => void

  // ── Sound effects preference ("Sons") ──────────────────────────────────
  /** Whether the session-end celebration sounds are on. Persisted by the
   *  caller via persistSfxEnabled() from src/lib/sfx.ts. */
  sfxEnabled: boolean
  setSfxEnabled: (enabled: boolean) => void
  /** Pronunciation voice. Persisted by the caller via persistVoice() from src/lib/voice.ts. */
  voice: Voice
  setVoice: (voice: Voice) => void
  /** "Modo fácil": reviews with options instead of flip cards. Persisted by the
   *  caller via persistEasyReview() from src/lib/easyReview.ts. */
  easyReview: boolean
  setEasyReview: (value: boolean) => void
}

// ---------------------------------------------------------------------------
// Store implementation
// ---------------------------------------------------------------------------

export const useAppStore = create<AppStore>((set) => ({
  // ── Auth ──────────────────────────────────────────────────────────────────
  session: null,
  sessionResolved: false,
  setAuthSession: (session) => set({ session, sessionResolved: true }),

  // ── Study session ─────────────────────────────────────────────────────────
  sessionMode: null,
  sessionQueue: [],
  setStudySession: (mode, queue) => set({ sessionMode: mode, sessionQueue: queue }),
  clearStudySession: () => set({ sessionMode: null, sessionQueue: [] }),

  // ── Daily progress ────────────────────────────────────────────────────────
  reviewedToday: 0,
  learnedToday: 0,
  incrementReviewed: (n = 1) => set((s) => ({ reviewedToday: s.reviewedToday + n })),
  incrementLearned: (n = 1) => set((s) => ({ learnedToday: s.learnedToday + n })),
  resetDailyProgress: () => set({ reviewedToday: 0, learnedToday: 0 }),

  // ── Japanese font preference ───────────────────────────────────────────
  // Initialise from localStorage so the picker shows the right selection
  // on first render without needing an extra effect.
  fontId: getPersistedFontId() ?? DEFAULT_FONT_ID,
  setFontId: (id) => set({ fontId: id }),

  // ── Color theme preference ─────────────────────────────────────────────
  // Initialise from localStorage so the picker shows the right selection
  // on first render without needing an extra effect.
  themeId: getPersistedThemeId(),
  setThemeId: (id) => set({ themeId: id }),

  // ── Sound effects preference ───────────────────────────────────────────
  sfxEnabled: getPersistedSfxEnabled(),
  setSfxEnabled: (enabled) => set({ sfxEnabled: enabled }),
  voice: getPersistedVoice(),
  setVoice: (voice) => set({ voice }),
  easyReview: getPersistedEasyReview(),
  setEasyReview: (easyReview) => set({ easyReview }),
}))

// ---------------------------------------------------------------------------
// Selector hooks — prefer these in components for focused re-renders
// ---------------------------------------------------------------------------

/** Returns the current Supabase session (null if logged out / not resolved). */
export function useAuthSession() {
  return useAppStore((s) => s.session)
}

/** Returns the auth session setter. Wire into onAuthStateChange in A1. */
export function useSetAuthSession() {
  return useAppStore((s) => s.setAuthSession)
}

/** True once the auth listener has fired at least once (see `sessionResolved`). */
export function useIsSessionResolved() {
  return useAppStore((s) => s.sessionResolved)
}

/** Returns daily progress counters. */
export function useDailyProgress() {
  return useAppStore(
    useShallow((s) => ({
      reviewedToday: s.reviewedToday,
      learnedToday: s.learnedToday,
    })),
  )
}

/** Returns the current session queue and mode. */
export function useSessionQueue() {
  return useAppStore(
    useShallow((s) => ({
      sessionMode: s.sessionMode,
      sessionQueue: s.sessionQueue,
    })),
  )
}

/** Returns the current Japanese font preference id. */
export function useFontId() {
  return useAppStore((s) => s.fontId)
}

/** Returns the font id setter (stable function reference). */
export function useSetFontId() {
  return useAppStore((s) => s.setFontId)
}

/** Returns the current color theme preference id. */
export function useThemeId() {
  return useAppStore((s) => s.themeId)
}

/** Returns the theme id setter (stable function reference). */
export function useSetThemeId() {
  return useAppStore((s) => s.setThemeId)
}
