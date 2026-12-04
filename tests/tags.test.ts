import { describe, expect, it } from 'vitest'
import { cleanTagName, knownTags, tagInfo, tagInfos, tagBook, type CustomTag } from '../src/lib/tags'

const custom: CustomTag[] = [
  { id: '11111111-1111-4111-8111-111111111111', kind: 'loss', name: 'Misplay' },
  { id: '22222222-2222-4222-8222-222222222222', kind: 'win', name: 'Good prizing' },
]
const book = tagBook(custom)

describe('tags', () => {
  it('shows auto tags by name and custom tags by their current name', () => {
    expect(tagInfo('loss', 'Mulligan', book)).toEqual({ ref: 'Mulligan', name: 'Mulligan', auto: true })
    expect(tagInfo('loss', custom[0].id, book)).toEqual({ ref: custom[0].id, name: 'Misplay', auto: false })
    // renamed: the game holds the id, so it follows the new name
    expect(tagInfo('loss', custom[0].id, tagBook([{ ...custom[0], name: 'Misplayed' }]))?.name).toBe('Misplayed')
  })

  it('drops deleted custom tags and shows old plain names as custom', () => {
    expect(tagInfo('loss', '33333333-3333-4333-8333-333333333333', book)).toBeNull()
    expect(tagInfo('loss', 'Bad prizing', book)).toEqual({ ref: 'Bad prizing', name: 'Bad prizing', auto: false })
    expect(tagInfo('loss', 'new:Bad prizing', book)?.name).toBe('Bad prizing')
    // an auto win tag on the loss side isn't auto there
    expect(tagInfo('loss', 'Fast setup', book)?.auto).toBe(false)
    expect(tagInfos('loss', ['Mulligan', '33333333-3333-4333-8333-333333333333'], book).map((t) => t.name)).toEqual(['Mulligan'])
  })

  it('offers every tag of a kind, most used first', () => {
    const k = knownTags([{ kind: 'loss', ref: custom[0].id, n: 50 }, { kind: 'loss', ref: 'Outpaced', n: 10 }], custom)
    expect(k.loss.slice(0, 2).map((t) => t.name)).toEqual(['Misplay', 'Outpaced'])
    expect(k.win.some((t) => t.name === 'Good prizing' && !t.auto)).toBe(true)
    expect(k.loss.some((t) => t.name === 'Good prizing')).toBe(false)
  })

  it('tidies typed names', () => {
    expect(cleanTagName('  bad   prizing ')).toBe('Bad prizing')
    expect(cleanTagName('   ')).toBe('')
  })
})
