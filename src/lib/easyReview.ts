import { useAppStore } from './store'
import { writePersistedEasyReview } from './easyReviewSetting'

export { EASY_REVIEW_STORAGE_KEY, getPersistedEasyReview } from './easyReviewSetting'

/** Persist the preference and apply it immediately (the store is the single source of truth). */
export function persistEasyReview(value: boolean): void {
  writePersistedEasyReview(value)
  useAppStore.getState().setEasyReview(value)
}
