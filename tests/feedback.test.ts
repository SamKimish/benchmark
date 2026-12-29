import { describe, expect, it } from 'vitest'
import { feedbackFor, rejected } from '@/lib/feedback'

const stats = {
  opp_archetype: 'zoroark',
  confidence: { my_archetype: 'high' as const, opp_archetype: 'low' as const, tags: { 'Slow start': 'medium' as const, Outpaced: 'low' as const }, win_tags: {} },
}
const before = { tags: ['Slow start', 'Outpaced', '0b7c5a52-1d2e-4c3f-9a8b-7c6d5e4f3a2b'], win_tags: [], opp_archetype: 'zoroark' }

describe('parser feedback', () => {
  it('records each auto tag taken off, with how sure the parser was', () => {
    const rows = feedbackFor('g1', before, { ...before, tags: ['Slow start'] }, stats, 7)
    // the custom tag taken off is the user's own, not the parser's
    expect(rows).toEqual([{ game_id: 'g1', kind: 'loss_tag', guess: 'Outpaced', confidence: 'low', correction: null, parser_version: 7 }])
  })

  it("records a changed opponent deck only when it was the parser's guess", () => {
    expect(feedbackFor('g1', before, { ...before, opp_archetype: 'zoroark,absol-mega' }, stats, 7)).toEqual([
      { game_id: 'g1', kind: 'opp_deck', guess: 'zoroark', confidence: 'low', correction: 'zoroark,absol-mega', parser_version: 7 },
    ])
    const chosen = { ...before, opp_archetype: 'gardevoir' }
    expect(feedbackFor('g1', chosen, { ...chosen, opp_archetype: 'zoroark' }, stats, 7)).toEqual([])
  })

  it('copes with games saved before confidence existed', () => {
    expect(feedbackFor('g1', before, { ...before, tags: [] }, { opp_archetype: null }, 7).map((r) => r.confidence)).toEqual([null, null])
  })

  it('keeps rejected tags apart by kind', () => {
    const r = rejected([{ kind: 'loss_tag', guess: 'Outpaced' }, { kind: 'win_tag', guess: 'Fast setup' }, { kind: 'opp_deck', guess: 'zoroark' }])
    expect([...r.loss]).toEqual(['Outpaced'])
    expect([...r.win]).toEqual(['Fast setup'])
  })
})

describe('learned decks', () => {
  const fix = (guess: string, correction: string) => ({ kind: 'opp_deck' as const, guess, correction })
  it('learns a guess corrected the same way twice', async () => {
    const { learnedDecks } = await import('@/lib/feedback')
    expect(learnedDecks([fix('zoroark', 'zoroark,absol-mega')])).toEqual(new Map())
    expect(learnedDecks([fix('zoroark', 'zoroark,absol-mega'), fix('zoroark', 'zoroark,absol-mega')])).toEqual(new Map([['zoroark', 'zoroark,absol-mega']]))
  })

  it('leaves a guess alone when corrections disagree', async () => {
    const { learnedDecks } = await import('@/lib/feedback')
    expect(learnedDecks([fix('dragapult', 'dragapult,dusknoir'), fix('dragapult', 'dragapult,dusknoir'), fix('dragapult', 'dragapult,blaziken'), fix('dragapult', 'dragapult,blaziken')])).toEqual(new Map())
    // tags removed and empty corrections don't teach a deck
    expect(learnedDecks([{ kind: 'loss_tag', guess: 'Outpaced', correction: null }, { kind: 'opp_deck', guess: 'x', correction: null }])).toEqual(new Map())
  })

  it("counts a change to a learned deck as a correction, so it can be unlearned", async () => {
    const learnedStats = { ...stats, opp_learned: true }
    const now = { ...before, opp_archetype: 'zoroark,absol-mega' }
    expect(feedbackFor('g1', now, { ...now, opp_archetype: 'zoroark' }, learnedStats, 7).map((r) => r.correction)).toEqual(['zoroark'])
    const { learnedDecks } = await import('@/lib/feedback')
    const taught = [fix('zoroark', 'zoroark,absol-mega'), fix('zoroark', 'zoroark,absol-mega')]
    expect(learnedDecks([...taught, fix('zoroark', 'zoroark')]).size).toBe(1)
    expect(learnedDecks([...taught, fix('zoroark', 'zoroark'), fix('zoroark', 'zoroark')]).size).toBe(0)
  })
})
