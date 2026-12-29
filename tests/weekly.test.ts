import { describe, expect, it } from 'vitest'
import { shiftWeek, weekStart, weekSummary, type WeekGame } from '../src/lib/weekly'

const g = (day: string, result: 'W' | 'L' | null, opp: string | null, tags: string[] = [], extra: Partial<WeekGame> = {}): WeekGame =>
  ({ played_at: `${day}T19:00:00Z`, result, opp_archetype: opp, tags, ...extra })

describe('weekStart', () => {
  it('is the Monday of the UK week', () => {
    expect(weekStart('2026-12-29T12:00:00Z')).toBe('2026-12-28')   // a Tuesday
    expect(weekStart('2026-12-28T00:30:00Z')).toBe('2026-12-28')   // Monday
    expect(weekStart('2027-01-03T23:30:00Z')).toBe('2026-12-28')   // Sunday night
    expect(weekStart('2026-07-05T23:30:00Z')).toBe('2026-07-06')   // already Monday in BST
    expect(shiftWeek('2026-12-28', -1)).toBe('2026-12-21')
  })
})

describe('weekSummary', () => {
  const start = '2026-12-21'
  it('counts the week against the four weeks before', () => {
    const s = weekSummary([
      g('2026-12-21', 'W', 'gardevoir'), g('2026-12-22', 'L', 'gardevoir', ['Slow start']), g('2026-12-27', 'L', 'dragapult', ['Slow start', 'Mulligan']),
      g('2026-12-28', 'L', 'dragapult', ['Outpaced']),            // next week
      g('2026-12-10', 'W', 'gardevoir'), g('2026-12-11', 'L', 'gardevoir', ['Mulligan']),
      g('2026-11-01', 'L', 'gardevoir', ['Slow start']),          // too long ago for the baseline
    ], start)
    expect(s.end).toBe('2026-12-27')
    expect(s.record).toEqual({ w: 1, l: 2 })
    expect(s.before).toEqual({ w: 1, l: 1 })
    expect(s.lossTags).toEqual([
      { tag: 'Slow start', n: 2, share: 1, baseline: 0 },
      { tag: 'Mulligan', n: 1, share: 0.5, baseline: 1 },
    ])
    expect(s.byOpp.map((o) => [o.opp, o.w, o.l])).toEqual([['gardevoir', 1, 1], ['dragapult', 0, 1]])
  })

  it('finds a new loss pattern against one deck', () => {
    const s = weekSummary([
      g('2026-12-22', 'L', 'gardevoir', ['Ability locked']), g('2026-12-20', 'L', 'gardevoir', ['Ability locked', 'Slow start']),
      g('2026-12-15', 'L', 'gardevoir', ['Ability locked']), g('2026-12-14', 'L', 'gardevoir', []), g('2026-12-13', 'L', 'gardevoir', ['Slow start']),
      g('2026-11-10', 'L', 'gardevoir', ['Slow start']), g('2026-11-09', 'L', 'gardevoir', ['Outpaced']), g('2026-11-08', 'L', 'gardevoir', ['Ability locked']),
    ], start)
    expect(s.patterns).toEqual([{ tag: 'Ability locked', opp: 'gardevoir', hits: 3, of: 5, before: { hits: 1, of: 3 } }])
  })

  it("doesn't call a reason new when it was just as common before", () => {
    const old = Array.from({ length: 6 }, (_, i) => g(`2026-11-0${i + 1}`, 'L', 'gardevoir', ['Slow start']))
    const s = weekSummary([...Array.from({ length: 3 }, () => g('2026-12-22', 'L', 'gardevoir', ['Slow start'])), ...old], start)
    expect(s.patterns).toEqual([])
  })

  it('only reports patterns with a loss this week', () => {
    const s = weekSummary(Array.from({ length: 3 }, (_, i) => g(`2026-12-1${i}`, 'L', 'gardevoir', ['Ability locked'])), start)
    expect(s.patterns).toEqual([])
  })

  it('counts pasted games by when they were saved, not Training Court imports', () => {
    const s = weekSummary([
      g('2026-12-01', 'W', null, [], { created_at: '2026-12-22T10:00:00Z', source: 'upload' }),
      g('2026-12-22', 'W', null, [], { created_at: '2026-12-22T10:00:00Z', source: 'training-court' }),
      g('2026-12-22', 'L', null, [], { created_at: '2026-12-29T10:00:00Z', source: 'upload' }),
    ], start)
    expect(s.pasted).toBe(1)
    expect(s.untagged).toBe(1)
  })
})
