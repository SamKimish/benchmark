import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { gameStats } from '../src/lib/parser'
import { timeline } from '../src/lib/parser/timeline'
import { HIDDEN_OPPONENT, newShareToken, opponentNames, replaceName, shareSnapshot } from '../src/lib/share'
import type { Game } from '../src/lib/types'

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8')

const game = (log: string, extra: Partial<Game> = {}): Game => {
  const s = gameStats(log)
  return {
    id: 'g1', deck_id: null, played_at: '2026-12-22T19:00:00Z', log, me: s.me, opponent: s.opponent, result: s.result,
    went_first: s.went_first, my_archetype: s.my_archetype, my_sprites: [], opp_archetype: s.opp_archetype, end_reason: s.end_reason,
    tags: s.tags, win_tags: s.win_tags, stats: s, source: 'upload', notes: 'private note', ...extra,
  }
}

describe('replaceName', () => {
  it('swaps whole names only', () => {
    expect(replaceName("Ash drew a card. Ash's Pikachu used Thunder. Ashley played.", 'Ash', 'X')).toBe("X drew a card. X's Pikachu used Thunder. Ashley played.")
    expect(replaceName('a.b drew', 'a.b', 'X')).toBe('X drew')
  })
})

describe('shareSnapshot', () => {
  for (const f of ['pult-loss.txt', 'pult-win.txt', 'ability-lock.txt']) {
    it(`takes the opponent's name out of ${f}`, () => {
      const g = game(fixture(f))
      expect(g.opponent).toBeTruthy()
      const snap = shareSnapshot(g, undefined, {}, false)
      const all = JSON.stringify(snap)
      expect(all).not.toContain(g.opponent!)
      expect(all).not.toContain('private note')
      expect(snap.opponent).toBeNull()
      // the redacted log still reads as the same game
      expect(snap.stats.prizes_taken).toBe(g.stats.prizes_taken)
      const tl = timeline(snap.log)
      expect(tl.opp).toBe(HIDDEN_OPPONENT)
      expect(tl.turns.length).toBe(timeline(g.log).turns.length)
      expect(snap.log).toContain(g.me)
    })
  }

  it('keeps the name when the player turns it on', () => {
    const g = game(fixture('pult-loss.txt'))
    const snap = shareSnapshot(g, undefined, {}, true)
    expect(snap.opponent).toBe(g.opponent)
    expect(snap.log).toBe(g.log)
  })

  it("finds the opponent in a log that stops before their first turn", () => {
    const log = 'Ash chose heads for the opening coin toss.\nMisty won the coin toss.\nMisty decided to go first.\nAsh drew 7 cards for the opening hand.\nMisty drew 7 cards for the opening hand.'
    expect(opponentNames(log, 'Ash', null)).toEqual(['Misty'])
  })

  it('shows custom tags by name', () => {
    const g = game(fixture('pult-loss.txt'), { tags: ['0b7a9c1e-1111-4222-8333-944455556666'] })
    expect(shareSnapshot(g, undefined, { '0b7a9c1e-1111-4222-8333-944455556666': 'Prized Rare Candy' }, false).tags)
      .toEqual([{ ref: '0b7a9c1e-1111-4222-8333-944455556666', name: 'Prized Rare Candy', auto: false }])
  })
})

it('makes long, URL-safe tokens', () => {
  const t = newShareToken()
  expect(t).toMatch(/^[\w-]{22}$/)
  expect(newShareToken()).not.toBe(t)
})
