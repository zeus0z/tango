/**
 * Public API for the session feature.
 *
 * Only import from this file when consuming session from other features/pages.
 */

export { SessionCardView } from './components/SessionCardView'
export { InfiniteReviewSessionView } from './components/InfiniteReviewSessionView'
export { SessionSummary } from './components/SessionSummary'
export { SessionProgress } from './components/SessionProgress'
export { RatingButtons } from './components/RatingButtons'
export { NextButton } from './components/NextButton'
export { IntroduceCharacter } from './components/IntroduceCharacter'
export {
  useSessionQueueQuery,
  useTeachingPlanQuery,
  useInfiniteReviewQueue,
  useLearntScriptCounts,
  useResetAbandonedGroup,
} from './hooks/useSessionQueue'
export {
  buildLearnTeachingQueue,
  buildReviewAllQueue,
  buildInfiniteReviewQueue,
  fetchLearntScriptCounts,
  resetAbandonedGroupIfAny,
} from './utils/buildSession'
export type { TeachingItem } from './utils/buildSession'
export { persistReview, fetchCardProgress } from './utils/persistReview'
export {
  saveLesson,
  buildLessonWrites,
  prepareLessonWrites,
  writeLesson,
  discardLessonLogs,
} from './utils/saveLesson'
export type { LessonAnswer } from './utils/saveLesson'
export { useAutoAdvance, AUTO_ADVANCE_DELAY_MS } from './hooks/useAutoAdvance'
export { useLessonExitGuard } from './hooks/useLessonExitGuard'
