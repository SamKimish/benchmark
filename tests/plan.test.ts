import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { gameStats } from '@/lib/parser'
import { deckAttackers, planFor, planFromAttackers } from '@/lib/parser/plan'
import { tcDeckPlan, type TcLog } from '@/lib/training-court'

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8')
const arr = (s: Set<string>) => [...s].sort()

describe('game plans', () => {
  it('keeps the hand-written Dragapult and Starmie Froslass plans', () => {
    const pult = planFor('dragapult,dusknoir', undefined, [])
    expect([arr(pult.attackers), arr(pult.lineBasics), arr(pult.lineEarly)]).toEqual([['dragapult'], ['dreepy'], ['drakloak', 'dreepy']])
    // Sam's Starmie Froslass deck is saved as 'starmie-mega,froslass', and gets the same plan as the Limitless key
    for (const key of ['starmie-mega,froslass-mega', 'starmie-mega,froslass']) {
      const p = planFor(key, undefined, [])
      expect(p.source).toBe('override')
      expect([arr(p.attackers), arr(p.lineBasics), arr(p.lineEarly)])
        .toEqual([['froslass-mega', 'starmie-mega'], ['snorunt', 'staryu'], ['froslass', 'snorunt', 'staryu']])
    }
  })

  it('works out the lines behind any attacker from the card data', () => {
    const p = planFromAttackers(['hydreigon'], 'deck')
    expect([arr(p.lineBasics), arr(p.lineEarly)]).toEqual([['deino'], ['deino', 'zweilous']])
    // a Basic attacker starts its own line, and has no weak early pieces
    const ray = planFor('rayquaza-mega', undefined, [])
    expect([arr(ray.lineBasics), arr(ray.lineEarly)]).toEqual([['rayquaza-mega'], []])
  })

  it('takes a deck\'s main attackers from who took its prizes', () => {
    const games: Record<string, number>[] = [{ 'Dragapult ex': 5, Munkidori: 1 }, { 'Dragapult ex': 4, 'Ability or effect': 2 }, { 'Dragapult ex': 6 }]
    expect(deckAttackers(games)).toEqual(['dragapult'])
    expect(deckAttackers([{ 'Scream Tail': 3, Drifloon: 3 }, { 'Scream Tail': 4, Drifloon: 2, 'Gardevoir ex': 1 }])).toEqual(['scream-tail', 'drifloon'])
    expect(deckAttackers([{ 'Dragapult ex': 6 }])).toEqual([])   // too few prizes to go on
    // an override beats the deck's own data; the deck's data beats the archetype's name
    expect(arr(planFor('dragapult', ['munkidori'], []).attackers)).toEqual(['dragapult'])
    expect(planFor('gardevoir,jellicent', ['scream-tail'], ['Gardevoir ex']).source).toBe('deck')
    expect(arr(planFor('gardevoir,jellicent', undefined, ['Gardevoir ex', 'Ralts']).attackers)).toEqual(['gardevoir'])
  })

  it('brings a Basic attacker online on its first attack, not its Ability', () => {
    // Mega Rayquaza ex is a Basic: it never evolves, and Ruler's Roar on turn 2 is an Ability
    const s = gameStats(fixture('rayquaza.txt'), { archetype: 'rayquaza-mega' })
    expect(s.first_attacker_turn).toBe(3)
    expect(s.tags).not.toContain('Slow start')
    expect(s.line_basics_by_t2).toBe(1)
  })

  it('gives a Dragapult Dudunsparce deck the Dragapult plan', () => {
    const s = gameStats(fixture('pult-loss.txt'), { archetype: 'dragapult,dudunsparce,crushing-hammer' })
    expect(s.tags).toEqual(gameStats(fixture('pult-loss.txt'), { archetype: 'dragapult' }).tags)
  })
})

describe('Training Court import', () => {
  const row = (archetype: string, decklist_id: string | null, created_at: string): TcLog =>
    ({ id: `${archetype}-${decklist_id}-${created_at}`, archetype, decklist_id, created_at, log: '', opp_archetype: null, result: 'W' })

  it('makes decks from a stranger\'s own labels, one version per list', () => {
    const rows = [
      row('dragapult', null, '2026-01-01'), row('dragapult', 'a', '2026-01-02'),
      row('gardevoir,jellicent', 'b', '2026-02-01'), row('gardevoir,jellicent', 'c', '2026-01-15'),
    ]
    const p = tcDeckPlan(rows)
    expect(p.decks.map((d) => `${d.name} ${d.version} ${d.active}`).sort())
      .toEqual(['Dragapult v1 true', 'Gardevoir / Jellicent v1 false', 'Gardevoir / Jellicent v2 true'])
    expect(p.deckOf(rows[0])).toBe(p.deckOf(rows[1]))   // no-list games join the deck's only list
    expect(p.deckOf(rows[3])!.version).toBe('v1')       // versions in the order first played
  })

  it('keeps Sam\'s own deck names for Sam\'s export', () => {
    const p = tcDeckPlan([row('dragapult', '2206a582-f4a8-4e91-8ee0-d619580591aa', '2026-10-16'), row('dragapult,dusknoir', null, '2026-03-01')])
    expect(p.decks.map((d) => `${d.name} ${d.version}`).sort()).toEqual(['Dragapult Dusknoir v2', 'Straight Pult v2'])
  })
})
