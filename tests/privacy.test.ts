import { describe, expect, it } from 'vitest'
import { hideOpponent, maskName } from '@/lib/privacy'

describe('maskName', () => {
  it('swaps a username wherever it stands as a whole name', () => {
    const log = "Turn # 2 - Ash99's Turn\nAsh99 drew a card.\nAsh99's Dreepy was Knocked Out!"
    expect(maskName(log, 'Ash99')).toBe("Turn # 2 - Opponent's Turn\nOpponent drew a card.\nOpponent's Dreepy was Knocked Out!")
  })
  it("leaves card names that contain the username alone", () => {
    expect(maskName('Pika played Pikachu ex.', 'Pika')).toBe('Opponent played Pikachu ex.')
  })
  it('copes with characters that mean something in a regex', () => {
    expect(maskName('a.b+c drew a card.', 'a.b+c')).toBe('Opponent drew a card.')
    expect(maskName('axb+c drew a card.', 'a.b+c')).toBe('axb+c drew a card.')
  })
  it('does nothing without a name', () => {
    expect(maskName('x', null)).toBe('x')
  })
})

describe('hideOpponent', () => {
  it('only drops the name when asked', () => {
    expect(hideOpponent({ opponent: 'Ash' }, true).opponent).toBeNull()
    expect(hideOpponent({ opponent: 'Ash' }, false).opponent).toBe('Ash')
  })
})
