import { describe, it, expect } from 'vitest'
import { buildEntries, ratePractice, requeueToEnd, startPractice, type Practice } from './hardReviewQueue'
import type { Card } from '@/types'

const mk = (character: string, romaji: string) => ({ id: character, character, romaji }) as Card
const cards = [mk('あ', 'a'), mk('い', 'i'), mk('う', 'u'), mk('え', 'e'), mk('お', 'o')]
const same = <T>(items: T[]) => [...items]
const ids = (p: Practice) => p.upcoming.map((e) => e.card.id)

describe('buildEntries', () => {
  it('alternates directions, starting with kana to sound', () => {
    expect(buildEntries(cards).map((e) => e.direction)).toEqual([
      'kana-to-sound',
      'sound-to-kana',
      'kana-to-sound',
      'sound-to-kana',
      'kana-to-sound',
    ])
  })

  it.each([
    ['じ', 'ji'],
    ['ぢ', 'ji'],
    ['ず', 'zu'],
    ['づ', 'zu'],
  ])('always asks %s from the kana', (character, romaji) => {
    const [, second] = buildEntries([cards[0], mk(character, romaji)])
    expect(second.direction).toBe('kana-to-sound')
  })
})

describe('ambiguous romaji', () => {
  it.each([
    ['ア', 'a', 'sound-to-kana'],
    ['あ', 'a', 'sound-to-kana'],
    ['ヂ', 'ji', 'kana-to-sound'],
    ['じ', 'ji', 'kana-to-sound'],
  ])('asks %s in position two as %s → %s', (character, romaji, direction) => {
    const [, second] = buildEntries([cards[1], mk(character, romaji)])
    expect(second.direction).toBe(direction)
  })
})

describe('requeueToEnd', () => {
  it('moves the item to the end', () => {
    expect(requeueToEnd([1, 2, 3], 0)).toEqual([2, 3, 1])
    expect(requeueToEnd([1], 0)).toEqual([1])
  })
})

describe('infinite practice', () => {
  it('starts kana to sound even after shuffling', () => {
    const p = startPractice(cards, <T>(items: T[]) => [...items].reverse())
    expect(ids(p)).toEqual(['お', 'え', 'う', 'い', 'あ'])
    expect(p.upcoming[0].direction).toBe('kana-to-sound')
  })

  it('brings a missed card back after two others, same direction', () => {
    const p = ratePractice(startPractice(cards, same), false, same)
    expect(ids(p)).toEqual(['い', 'う', 'あ', 'え', 'お'])
    expect(p.upcoming[2].direction).toBe('kana-to-sound')
  })

  it('uses the passed pile when fewer than two cards remain', () => {
    let p = startPractice(cards.slice(0, 3), same)
    p = ratePractice(p, true, same) // あ passed
    p = ratePractice(p, true, same) // い passed
    p = ratePractice(p, false, same) // う missed
    expect(ids(p)).toEqual(['あ', 'い', 'う'])
    expect(p.passed).toEqual([])
  })

  it('flips the direction of a passed card for the next pass', () => {
    let p = startPractice(cards.slice(0, 2), same)
    p = ratePractice(p, true, same)
    p = ratePractice(p, true, same)
    expect(p.upcoming.map((e) => [e.card.id, e.direction])).toEqual([
      ['あ', 'sound-to-kana'],
      ['い', 'kana-to-sound'],
    ])
  })

  it('never flips an ambiguous card', () => {
    const p = ratePractice(startPractice([mk('じ', 'ji')], same), true, same)
    expect(p.upcoming[0].direction).toBe('kana-to-sound')
  })

  it('does not repeat the last card at the start of the next pass', () => {
    let p = startPractice(cards.slice(0, 3), same)
    p = ratePractice(p, true, same)
    p = ratePractice(p, true, same)
    // A shuffle that would put the just-passed card first.
    p = ratePractice(p, true, <T>(items: T[]) => [...items].reverse())
    expect(ids(p)).toEqual(['い', 'あ', 'う'])
  })

  it.each([1, 2, 3, 5])('loops with %i card(s), never twice in a row unless alone', (n) => {
    // Deterministic pseudo random ratings and shuffles.
    let seed = n
    const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647
    const mix = <T>(items: T[]) => [...items].sort(() => rand() - 0.5)
    let p = startPractice(cards.slice(0, n), mix)
    for (let i = 0; i < 500; i++) {
      const before = p.upcoming[0].card.id
      p = ratePractice(p, rand() > 0.4, mix)
      expect(new Set([...p.upcoming, ...p.passed].map((e) => e.card.id)).size).toBe(n)
      expect(p.upcoming.length + p.passed.length).toBe(n)
      if (n > 1) expect(p.upcoming[0].card.id).not.toBe(before)
      else expect(p.upcoming[0].card.id).toBe(before)
    }
  })
})
