import { describe, it, expect } from 'vitest'
import { accuracyOf, animatableCharacters, popSchedule } from './celebration'

describe('popSchedule', () => {
  it('matches the approved mock for 5 tiles', () => {
    const s = popSchedule(5)
    expect([0, 1, 2, 3, 4].map(s.popAt)).toEqual([350, 620, 890, 1160, 1430])
    expect(s.endAt).toBe(1750)
  })

  it('tightens the step for long lessons so it stays short', () => {
    expect(popSchedule(10).step).toBeLessThan(270)
    expect(popSchedule(10).endAt).toBeLessThan(2800)
  })
})

describe('animatableCharacters', () => {
  it('keeps lesson order, dakuten included, drops duplicates and non-map characters', () => {
    expect(animatableCharacters(['は', 'ぱ', 'は', 'x', 'ア'])).toEqual(['は', 'ぱ'])
  })
})

describe('accuracyOf', () => {
  it('rounds, and is 0 with no reviews', () => {
    expect(accuracyOf({ totalReviewed: 15, totalCorrect: 14, newLearned: 0 })).toBe(93)
    expect(accuracyOf({ totalReviewed: 0, totalCorrect: 0, newLearned: 0 })).toBe(0)
  })
})
