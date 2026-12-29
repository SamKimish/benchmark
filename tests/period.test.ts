import { describe, expect, it } from 'vitest'
import { resolvePeriod } from '../src/lib/period'
import { monthOf, periodSummary, type WeekGame } from '../src/lib/weekly'

const today = '2026-12-29'

describe('resolvePeriod', () => {
  it('defaults to this week, with paging back', () => {
    const p = resolvePeriod({}, today, null)
    expect([p.kind, p.start, p.end, p.title, p.current, p.prev, p.next]).toEqual(['week', '2026-12-28', '2027-01-03', 'This week', true, '2026-12-21', undefined])
    expect(resolvePeriod({ p: 'week', at: '2026-12-22' }, today, null).title).toBe('Last week')
  })
  it('does calendar months against the month before', () => {
    const p = resolvePeriod({ p: 'month', at: '2026-11-15' }, today, null)
    expect([p.start, p.end, p.title, p.baselineFrom, p.prev, p.next]).toEqual(['2026-11-01', '2026-11-30', 'November 2026', '2026-10-01', '2026-10-31', '2026-12-01'])
    expect(resolvePeriod({ p: 'month' }, today, null).title).toBe('This month')
    expect(monthOf('2028-02-10')).toEqual({ start: '2028-02-01', end: '2028-02-29' })
  })
  it('does rolling, all-time and custom ranges', () => {
    expect(resolvePeriod({ p: '30d' }, today, null)).toMatchObject({ start: '2026-11-30', end: today, baselineFrom: '2026-10-31' })
    expect(resolvePeriod({ p: 'all' }, today, '2026-10-01')).toMatchObject({ start: '2026-10-01', beforeLabel: '' })
    expect(resolvePeriod({ p: 'custom', from: '2026-12-20', to: '2026-12-01' }, today, null)).toMatchObject({ start: '2026-12-01', end: '2026-12-20', dates: '20 days' })
    expect(resolvePeriod({ p: 'nonsense', at: 'x' }, today, null).kind).toBe('week')
  })
})

it('summarises any stretch against the baseline given', () => {
  const g = (day: string, result: 'W' | 'L'): WeekGame => ({ played_at: `${day}T19:00:00Z`, result, opp_archetype: null, tags: [] })
  const s = periodSummary([g('2026-11-02', 'W'), g('2026-11-30', 'L'), g('2026-10-05', 'L'), g('2026-09-30', 'W')], '2026-11-01', '2026-11-30', undefined, '2026-10-01')
  expect([s.record, s.before]).toEqual([{ w: 1, l: 1 }, { w: 0, l: 1 }])
})
