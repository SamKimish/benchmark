/** The one line at the top of Matches: your recent record, and what most of those losses had in common. */

export interface HeadlineGame { played_at: string; result: 'W' | 'L' | null; tags: string[] }

export interface Headline {
  /** 'week' = the last 7 days; 'recent' = your last few games, when none were in the last 7 days */
  period: 'week' | 'recent'
  games: number
  wins: number
  losses: number
  /** the loss reason on the most of those losses (stored ref), when it is on at least two */
  topLoss: { ref: string; n: number } | null
}

const DAY = 86_400_000
/** How many games "recent" means when nothing was played in the last 7 days. */
export const RECENT = 10

/**
 * The headline for a list of games, newest first. A loss reason has to be on two or more of the
 * losses to be named, so a single odd game doesn't read as a pattern. Ties go to the reason seen first.
 */
export function weekHeadline(games: HeadlineGame[], now = Date.now()): Headline | null {
  const done = games.filter((g) => g.result)
  if (!done.length) return null
  const week = done.filter((g) => now - new Date(g.played_at).getTime() < 7 * DAY)
  const period = week.length ? 'week' : 'recent'
  const xs = week.length ? week : done.slice(0, RECENT)
  const wins = xs.filter((g) => g.result === 'W').length
  const counts = new Map<string, number>()
  for (const g of xs) if (g.result === 'L') for (const t of g.tags) counts.set(t, (counts.get(t) ?? 0) + 1)
  let topLoss: Headline['topLoss'] = null
  for (const [ref, n] of counts) if (n >= 2 && n > (topLoss?.n ?? 0)) topLoss = { ref, n }
  return { period, games: xs.length, wins, losses: xs.length - wins, topLoss }
}
