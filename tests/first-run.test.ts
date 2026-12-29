import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { seenCards } from '@/lib/parser/seen-cards'
import { seenDecklist } from '@/lib/seen-deck'
import { weekHeadline } from '@/lib/headline'
import { sampleGame } from '@/lib/sample-game'
import { SAMPLE_LOG } from '@/lib/sample-log'
import { parseDecklist, total } from '@/lib/decklist'

const fixture = (f: string) => readFileSync(`tests/fixtures/${f}.txt`, 'utf8')

describe('seenCards', () => {
  test('counts the copies a log proves you had, from the exporter\'s side only', () => {
    const s = seenCards(fixture('ability-lock'))
    expect(s.get('Dreepy')).toBe(3)
    expect(s.get('Drakloak')).toBe(3)
    expect(s.get('Dragapult ex')).toBe(2)
    expect(s.get('Crushing Hammer')).toBe(3)
    // the opponent's Mega Rayquaza deck isn't mixed in
    expect([...s.keys()].some((n) => /Rayquaza/.test(n))).toBe(false)
    for (const [n, k] of s) if (!/^Basic .* Energy$/.test(n)) expect(k).toBeLessThanOrEqual(4)
  })
})

describe('seenDecklist', () => {
  test('sorts the cards into a list the deck editor reads', () => {
    const list = seenDecklist(fixture('lopunny'))
    expect(list).toMatch(/^Pokémon: \d+\n/)
    const es = parseDecklist(list)
    expect(es.find((e) => e.name === 'Mega Lopunny ex')?.t).toBe('P')
    expect(es.find((e) => e.name === 'Ultra Ball')?.t).toBe('T')
    expect(es.find((e) => e.name === 'Enriching Energy')?.t).toBe('E')
    expect(total(es)).toBe([...seenCards(fixture('lopunny')).values()].reduce((a, b) => a + b, 0))
  })
})

describe('weekHeadline', () => {
  const now = Date.parse('2026-12-29T12:00:00Z')
  const g = (daysAgo: number, result: 'W' | 'L', tags: string[] = []) =>
    ({ played_at: new Date(now - daysAgo * 86_400_000).toISOString(), result, tags })

  test('the last 7 days, with the loss reason on the most losses', () => {
    const h = weekHeadline([g(0, 'W'), g(1, 'L', ['Slow start', 'Mulligan']), g(2, 'L', ['Slow start']), g(3, 'L', ['Mulligan', 'Slow start']), g(9, 'L', ['Outpaced'])], now)
    expect(h).toEqual({ period: 'week', games: 4, wins: 1, losses: 3, topLoss: { ref: 'Slow start', n: 3 } })
  })

  test('falls back to the last 10 games, and names no reason seen only once', () => {
    const games = Array.from({ length: 12 }, (_, i) => g(10 + i, i % 2 ? 'W' : 'L', [`r${i}`]))
    const h = weekHeadline(games, now)!
    expect(h.period).toBe('recent')
    expect(h.games).toBe(10)
    expect(h.topLoss).toBeNull()
  })

  test('nothing to say with no finished games', () => {
    expect(weekHeadline([{ played_at: new Date(now).toISOString(), result: null, tags: [] }], now)).toBeNull()
  })
})

describe('sample game', () => {
  test('carries no real player names and reads as a loss with reasons', () => {
    expect(SAMPLE_LOG).not.toMatch(/Kimish/)
    const s = sampleGame()
    expect(s.result).toBe('L')
    expect(s.tags.length).toBeGreaterThan(0)
    expect(s.opponent).toBe('Rival22')
  })
})
