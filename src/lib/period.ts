import { dayParts } from './format'
import { addDays, baselineStart, daysIn, monthOf, weekStart } from './weekly'

/** The stretches of time the Review page can look at. */
export const PERIODS = [
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: '30d', label: 'Last 30 days' },
  { id: '90d', label: 'Last 90 days' },
  { id: 'all', label: 'All time' },
  { id: 'custom', label: 'Custom dates' },
] as const
export type PeriodKind = (typeof PERIODS)[number]['id']

export interface Period {
  kind: PeriodKind
  start: string
  end: string
  /** 'This week', 'December 2026', 'Last 30 days', '1 Dec – 15 Dec' */
  title: string
  /** the dates, for under the title */
  dates: string
  /** whether the period runs up to today (so its numbers are "so far") */
  current: boolean
  /** where the comparison stretch starts (it ends the day before `start`), and what to call it */
  baselineFrom: string
  beforeLabel: string
  /** a day inside the period before / after, for week and month paging */
  prev?: string
  next?: string
}

const DAY = /^\d{4}-\d{2}-\d{2}$/
const valid = (s: string | undefined): s is string => !!s && DAY.test(s) && !Number.isNaN(Date.parse(`${s}T12:00:00Z`))
const range = (a: string, b: string) => `${dayParts(a).date} – ${dayParts(b).date}`

/**
 * Read the period from the page's query (`p`, and `at` for week/month paging or `from`/`to` for custom dates).
 * `today` is a UK day; `earliest` the first day with a game, for All time.
 */
export function resolvePeriod(q: { p?: string; at?: string; from?: string; to?: string }, today: string, earliest: string | null): Period {
  const kind = (PERIODS.some((x) => x.id === q.p) ? q.p : 'week') as PeriodKind
  const at = valid(q.at) && q.at <= today ? q.at : today
  if (kind === 'week') {
    const start = weekStart(`${at}T12:00:00Z`), end = addDays(start, 6)
    const current = end >= today
    return {
      kind, start, end, current, title: current ? 'This week' : start === weekStart(`${addDays(today, -7)}T12:00:00Z`) ? 'Last week' : `Week of ${dayParts(start).date}`,
      dates: range(start, end), baselineFrom: addDays(start, -28), beforeLabel: 'The 4 weeks before',
      prev: addDays(start, -7), next: current ? undefined : addDays(start, 7),
    }
  }
  if (kind === 'month') {
    const { start, end } = monthOf(at)
    const current = end >= today
    const name = new Date(`${start}T12:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    return {
      kind, start, end, current, title: current ? 'This month' : name, dates: current ? `${name}` : range(start, end),
      baselineFrom: monthOf(addDays(start, -1)).start, beforeLabel: 'The month before',
      prev: addDays(start, -1), next: current ? undefined : addDays(end, 1),
    }
  }
  if (kind === '30d' || kind === '90d') {
    const n = kind === '30d' ? 30 : 90
    const start = addDays(today, 1 - n)
    return { kind, start, end: today, current: true, title: `Last ${n} days`, dates: range(start, today), baselineFrom: addDays(start, -n), beforeLabel: `The ${n} days before` }
  }
  if (kind === 'all') {
    const start = earliest && earliest < today ? earliest : today
    return { kind, start, end: today, current: true, title: 'All time', dates: range(start, today), baselineFrom: start, beforeLabel: '' }
  }
  let [start, end] = [valid(q.from) ? q.from : addDays(today, -13), valid(q.to) ? q.to : today]
  if (start > end) [start, end] = [end, start]
  const n = daysIn(start, end)
  return {
    kind, start, end, current: end >= today, title: range(start, end), dates: `${n} ${n === 1 ? 'day' : 'days'}`,
    baselineFrom: baselineStart(start, end), beforeLabel: `The ${Math.max(28, n)} days before`,
  }
}
