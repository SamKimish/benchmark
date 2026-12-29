import { dayKey } from './format'

/** The parts of a game the weekly summary reads. */
export interface WeekGame {
  played_at: string
  /** when it was saved; pasted games count towards the week they were pasted in */
  created_at?: string
  result: 'W' | 'L' | null
  opp_archetype: string | null
  /** loss reasons, as stored on the game (auto tag names or custom tag ids) */
  tags: string[]
  deck_id?: string | null
  source?: string
}

/** A loss reason that has started showing up: `hits` of the last `of` losses (vs `opp`, or overall when null). */
export interface Pattern {
  tag: string
  opp: string | null
  hits: number
  of: number
  /** the same reason in the losses before those, for "up from …" */
  before: { hits: number; of: number }
}

export interface TagRow {
  tag: string
  n: number
  /** share of this week's losses */
  share: number
  /** share of the losses in the weeks before, null when there were none */
  baseline: number | null
}

export interface Record3 { w: number; l: number }

export interface WeekSummary {
  start: string
  /** the last day of the week (inclusive) */
  end: string
  record: Record3
  /** the same over the stretch just before (see `baselineStart`) */
  before: Record3
  lossTags: TagRow[]
  byOpp: { opp: string | null; w: number; l: number; topTag: string | null }[]
  byDeck: { deck: string | null; w: number; l: number }[]
  patterns: Pattern[]
  /** games pasted or uploaded this week (Training Court imports don't count) */
  pasted: number
  /** losses this week with no reason on them */
  untagged: number
}

/** The "usual" numbers come from at least this many days just before the period (or the period's own length, if longer). */
export const BASELINE_DAYS = 28

export const addDays = (key: string, n: number) => {
  const d = new Date(`${key}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** The Monday (YYYY-MM-DD, UK time) of the week a moment falls in. */
export function weekStart(iso: string): string {
  const key = dayKey(iso)
  const dow = (new Date(`${key}T12:00:00Z`).getUTCDay() + 6) % 7   // Monday = 0
  return addDays(key, -dow)
}

export const shiftWeek = (start: string, weeks: number) => addDays(start, 7 * weeks)

/** Days from one YYYY-MM-DD to another, both counted. */
export const daysIn = (start: string, end: string) => Math.round((Date.parse(`${end}T12:00:00Z`) - Date.parse(`${start}T12:00:00Z`)) / 864e5) + 1

/** Where the comparison stretch before a period starts: BASELINE_DAYS back, or the period's length if longer. */
export const baselineStart = (start: string, end: string) => addDays(start, -Math.max(BASELINE_DAYS, daysIn(start, end)))

/** The first and last day of the month a YYYY-MM-DD falls in. */
export function monthOf(key: string): { start: string; end: string } {
  const [y, m] = key.split('-').map(Number)
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const mm = String(m).padStart(2, '0')
  return { start: `${y}-${mm}-01`, end: `${y}-${mm}-${String(last).padStart(2, '0')}` }
}

const record = (xs: WeekGame[]): Record3 => ({ w: xs.filter((g) => g.result === 'W').length, l: xs.filter((g) => g.result === 'L').length })

function counts(xs: WeekGame[]) {
  const m = new Map<string, number>()
  for (const g of xs) for (const t of new Set(g.tags)) m.set(t, (m.get(t) ?? 0) + 1)
  return m
}

/**
 * Reasons that turn up in most of the latest losses but rarely before them: in at least `min` of the last
 * `window` losses (and 60% of them), and at least 25 points more often than in the (at least 3) losses before.
 */
function rising(losses: WeekGame[], opp: string | null, window: number, min: number): Pattern[] {
  const last = losses.slice(0, window)
  const earlier = losses.slice(window)
  // without a few older losses to compare with, nothing can be called new
  if (last.length < min || earlier.length < 3) return []
  const out: Pattern[] = []
  for (const [tag, hits] of counts(last)) {
    if (hits < min || hits / last.length < 0.6) continue
    const was = earlier.filter((g) => g.tags.includes(tag)).length
    if (was / earlier.length > hits / last.length - 0.25) continue
    out.push({ tag, opp, hits, of: last.length, before: { hits: was, of: earlier.length } })
  }
  return out
}

/**
 * Where a week's losses came from: the record against the weeks before, loss reasons with how usual they are,
 * losses by opponent deck and by your deck, and loss patterns that have just started (such as "3 of your last 5
 * losses vs Gardevoir: Ability locked"). A pattern is only reported when one of its losses is in this week.
 */
export function weekSummary(games: WeekGame[], start: string, deckName: (id: string | null | undefined) => string | null = () => null): WeekSummary {
  return periodSummary(games, start, addDays(start, 6), deckName)
}

/** The same for any stretch of days, `start` to `end` (UK days, both counted). */
export function periodSummary(games: WeekGame[], start: string, end: string, deckName: (id: string | null | undefined) => string | null = () => null,
  from = baselineStart(start, end)): WeekSummary {
  const inWeek = (iso: string) => { const k = dayKey(iso); return k >= start && k <= end }
  const week = games.filter((g) => inWeek(g.played_at))
  const prior = games.filter((g) => { const k = dayKey(g.played_at); return k >= from && k < start })
  const weekLosses = week.filter((g) => g.result === 'L')
  const priorLosses = prior.filter((g) => g.result === 'L')

  const now = counts(weekLosses), then = counts(priorLosses)
  const lossTags = [...now.entries()].map(([tag, n]) => ({
    tag, n, share: n / weekLosses.length, baseline: priorLosses.length ? (then.get(tag) ?? 0) / priorLosses.length : null,
  })).sort((a, b) => b.n - a.n || a.tag.localeCompare(b.tag))

  const group = <K,>(xs: WeekGame[], key: (g: WeekGame) => K) => {
    const m = new Map<K, WeekGame[]>()
    for (const g of xs) m.set(key(g), [...(m.get(key(g)) ?? []), g])
    return m
  }
  const byOpp = [...group(week.filter((g) => g.result), (g) => g.opp_archetype).entries()].map(([opp, xs]) => {
    const top = [...counts(xs.filter((g) => g.result === 'L')).entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]
    return { opp, ...record(xs), topTag: top && top[1] >= 2 ? top[0] : null }
  }).sort((a, b) => b.l - a.l || b.w + b.l - (a.w + a.l))
  const byDeck = [...group(week.filter((g) => g.result), (g) => deckName(g.deck_id)).entries()].map(([deck, xs]) => ({ deck, ...record(xs) }))
    .sort((a, b) => b.w + b.l - (a.w + a.l))

  // patterns as of the end of the week, newest loss first
  const losses = games.filter((g) => g.result === 'L' && dayKey(g.played_at) <= end).sort((a, b) => b.played_at.localeCompare(a.played_at))
  const recent = (xs: WeekGame[]) => xs.some((g) => inWeek(g.played_at))
  const patterns: Pattern[] = []
  for (const [opp, xs] of group(losses, (g) => g.opp_archetype)) {
    if (opp && recent(xs.slice(0, 5))) patterns.push(...rising(xs, opp, 5, 3))
  }
  if (recent(losses.slice(0, 10))) {
    for (const p of rising(losses, null, 10, 5)) if (!patterns.some((q) => q.tag === p.tag)) patterns.push(p)
  }
  patterns.sort((a, b) => b.hits / b.of - a.hits / a.of || b.hits - a.hits)

  return {
    start, end, record: record(week), before: record(prior), lossTags, byOpp, byDeck,
    patterns: patterns.slice(0, 4),
    pasted: games.filter((g) => g.source !== 'training-court' && g.created_at && inWeek(g.created_at)).length,
    untagged: weekLosses.filter((g) => !g.tags.length).length,
  }
}
