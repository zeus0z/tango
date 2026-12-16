/**
 * /progress — Progress & stats dashboard.
 *
 * Edit mode ("Marcar os que já sei"): the map becomes a selectable grid; Salvar upserts the
 * picked kana as known (source='known') in one batch. See docs/FEATURES.md.
 *
 * Sections:
 *   1. Interactive alphabet progress map (AlphabetProgressMap size="lg")
 *      Tapping a character opens CharacterDetailDialog.
 *   2. Study history heatmap (StudyHeatmap) — last 12 weeks.
 *   3. Weak cards list (WeakCardsList) — lowest accuracy, min 3 reviews.
 *
 * All data via TanStack Query hooks in src/features/progress/hooks/useProgressData.ts.
 * Auth via useAuth — userId gates all queries.
 */

import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import Layout from '@/components/Layout'
import PageTransition from '@/components/PageTransition'
import AlphabetProgressMap from '@/components/AlphabetProgressMap'
import { useAuth } from '@/features/auth/useAuth'
import {
  useProgressMap,
  useStudyHistory,
  useWeakCards,
  useMarkKnown,
  useUnmarkKnown,
  KnownKanaIntro,
  KnownKanaSaveBar,
  CharacterDetailDialog,
  StudyHeatmap,
  WeakCardsList,
} from '@/features/progress'
import type { MasteryState } from '@/types'
import { t } from '@/lib/constants/strings'

// ---------------------------------------------------------------------------
// Section header helper
// ---------------------------------------------------------------------------

function SectionHeader({ title }: { title: string }) {
  return (
    <h2 className="text-base font-semibold text-foreground">{title}</h2>
  )
}

// ---------------------------------------------------------------------------
// Page component
// ---------------------------------------------------------------------------

export default function ProgressPage() {
  const { user } = useAuth()
  const userId = user?.id

  // -- Data ------------------------------------------------------------------
  const { data: progressData, isLoading: mapLoading } = useProgressMap(userId)
  const { data: history, isLoading: historyLoading } = useStudyHistory(userId)
  const { data: weakCards, isLoading: weakLoading } = useWeakCards(userId)

  // -- Dialog state ----------------------------------------------------------
  const [selectedChar, setSelectedChar] = useState<string | null>(null)

  const masteryMap: Record<string, MasteryState> = progressData?.mastery ?? {}
  const detailMap = progressData?.detail ?? {}

  const selectedProgress = selectedChar ? detailMap[selectedChar] : undefined
  const selectedMastery: MasteryState = selectedChar
    ? (masteryMap[selectedChar] ?? 'Unseen')
    : 'Unseen'

  // -- Edit mode ("Marcar os que já sei") ------------------------------------
  const [editing, setEditing] = useState(false)
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set())
  const markKnown = useMarkKnown(userId)
  const unmarkKnown = useUnmarkKnown(userId)

  // Focus: entering edit mode moves focus to the intro note (the toggle button disappears);
  // leaving it (Cancelar / Salvar) returns focus to the "Marcar os que já sei" button.
  const editButtonRef = useRef<HTMLButtonElement>(null)
  const introRef = useRef<HTMLDivElement>(null)
  const wasEditing = useRef(false)
  useEffect(() => {
    if (editing) introRef.current?.focus()
    else if (wasEditing.current) editButtonRef.current?.focus()
    wasEditing.current = editing
  }, [editing])

  // Only Unseen / Learning kana can be picked: Revisando / Dominado are already in review.
  const isSelectable = (character: string) => {
    const m = masteryMap[character] ?? 'Unseen'
    return m === 'Unseen' || m === 'Learning'
  }

  const startEditing = () => {
    setPending(new Set())
    setEditing(true)
  }
  const stopEditing = () => {
    setEditing(false)
    setPending(new Set())
  }
  const toggleOne = (character: string) =>
    setPending((prev) => {
      const next = new Set(prev)
      if (!next.delete(character)) next.add(character)
      return next
    })
  const toggleRow = (characters: string[], select: boolean) =>
    setPending((prev) => {
      const next = new Set(prev)
      for (const c of characters) {
        if (select) next.add(c)
        else next.delete(c)
      }
      return next
    })

  const savePending = async () => {
    const characters = [...pending]
    try {
      const saved = await markKnown.mutateAsync(characters)
      toast.success(t.knownKana.savedToast(saved))
      stopEditing()
    } catch {
      toast.error(t.knownKana.saveError)
    }
  }

  const markSelectedKnown = async () => {
    if (!selectedChar) return
    try {
      await markKnown.mutateAsync([selectedChar])
    } catch {
      toast.error(t.knownKana.saveError)
    }
  }
  const undoSelectedKnown = async () => {
    if (!selectedChar) return
    try {
      const removed = await unmarkKnown.mutateAsync(selectedChar)
      // The server guards (known, never reviewed) can disagree with a stale screen.
      if (!removed) toast.error(t.knownKana.undoBlocked)
    } catch {
      toast.error(t.knownKana.undoError)
    }
  }

  // -------------------------------------------------------------------------

  return (
    <PageTransition>
      <Layout>
        <div className="flex flex-1 flex-col gap-6 px-4 py-6 pb-safe">
          {/* Page title */}
          <div>
            <h1 className="text-2xl font-bold text-foreground">{t.progress.title}</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              {t.progress.subtitle}
            </p>
          </div>

          {/* ── Section 1: Alphabet map ─────────────────────────────────── */}
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <SectionHeader title={t.progress.hiraganaMap} />
              {editing ? (
                <span className="text-xs font-semibold text-cta-learn-tip">
                  {t.knownKana.editModeLabel}
                </span>
              ) : (
                !mapLoading && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-9 gap-2 rounded-lg px-3 text-[13px]"
                    ref={editButtonRef}
                    onClick={startEditing}
                  >
                    <Pencil aria-hidden="true" />
                    {t.knownKana.editButton}
                  </Button>
                )
              )}
            </div>
            {editing && (
              <div ref={introRef} tabIndex={-1} className="outline-none">
                <KnownKanaIntro
                  selected={pending}
                  isSelectable={isSelectable}
                  onToggleRow={toggleRow}
                />
              </div>
            )}
            {mapLoading ? (
              <div className="flex justify-center py-8">
                <span className="text-sm text-muted-foreground">{t.progress.loadingMap}</span>
              </div>
            ) : (
              <AlphabetProgressMap
                progress={masteryMap}
                size="lg"
                onCellPress={setSelectedChar}
                edit={
                  editing
                    ? { selected: pending, isSelectable, onToggle: toggleOne }
                    : undefined
                }
              />
            )}

            {/* Legend */}
            {!mapLoading && !editing && (
              <div className="flex flex-wrap justify-center gap-3 pt-1">
                {(['Unseen', 'Learning', 'Review', 'Mastered'] as MasteryState[]).map((state) => {
                  const colours: Record<MasteryState, string> = {
                    Unseen: 'bg-status-unseen border border-border-strong/40',
                    Learning: 'bg-status-learning',
                    Review: 'bg-status-reviewing',
                    Mastered: 'bg-status-mastered',
                  }
                  return (
                    <div key={state} className="flex items-center gap-1.5">
                      <div className={`h-3 w-3 rounded-sm ${colours[state]}`} />
                      <span className="text-xs text-muted-foreground">{t.mastery[state]}</span>
                    </div>
                  )
                })}
              </div>
            )}
          </section>

          {/* ── Section 2: Study history heatmap ───────────────────────── */}
          <section className="flex flex-col gap-3">
            <SectionHeader title={t.progress.studyHistory} />
            {historyLoading ? (
              <div className="flex justify-center py-6">
                <span className="text-sm text-muted-foreground">{t.progress.loadingHistory}</span>
              </div>
            ) : !history || history.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">
                {t.progress.noHistory}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <StudyHeatmap data={history} />
              </div>
            )}
          </section>

          {/* ── Section 3: Weak cards ───────────────────────────────────── */}
          <section className="flex flex-col gap-3">
            <SectionHeader title={t.progress.weakCards} />
            <p className="text-xs text-muted-foreground -mt-1">
              {t.progress.weakCardsDescription}
            </p>
            {weakLoading ? (
              <div className="flex justify-center py-6">
                <span className="text-sm text-muted-foreground">{t.progress.loading}</span>
              </div>
            ) : (
              <WeakCardsList
                rows={weakCards ?? []}
                masteryMap={masteryMap}
                onCharacterPress={setSelectedChar}
              />
            )}
          </section>
        </div>

        {/* ── Edit mode: sticky Cancelar / Salvar (n) ────────────────────── */}
        {editing && (
          <KnownKanaSaveBar
            count={pending.size}
            saving={markKnown.isPending}
            onCancel={stopEditing}
            onSave={() => void savePending()}
          />
        )}

        {/* ── Character detail dialog ────────────────────────────────────── */}
        <CharacterDetailDialog
          character={selectedChar}
          progressRow={selectedProgress}
          mastery={selectedMastery}
          busy={markKnown.isPending || unmarkKnown.isPending}
          onMarkKnown={() => void markSelectedKnown()}
          onUndoKnown={() => void undoSelectedKnown()}
          onClose={() => setSelectedChar(null)}
        />
      </Layout>
    </PageTransition>
  )
}
