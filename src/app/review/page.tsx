import { redirect } from 'next/navigation'
import { requireUser } from '@/lib/supabase/server'
import { dayKey } from '@/lib/format'
import { tagBook } from '@/lib/tags'
import { loadCustomTags } from '@/lib/tag-store'
import { resolvePeriod } from '@/lib/period'
import { periodSummary, type WeekGame } from '@/lib/weekly'
import type { Deck } from '@/lib/types'
import ReviewView from './ReviewView'

export const metadata = { title: 'Review · BenchMark' }

const PAGE = 1000

type Q = { p?: string; at?: string; from?: string; to?: string; deck?: string; w?: string }

export default async function Review({ searchParams }: { searchParams: Promise<Q> }) {
  const q = await searchParams
  // links from before the page could look at other periods
  if (q.w && !q.p) redirect(`/review?p=week&at=${encodeURIComponent(q.w)}`)
  const { supabase } = await requireUser()

  const cols = 'played_at, created_at, result, opp_archetype, tags, deck_id, source'
  const page = (from: number, count = false) => supabase.from('games').select(cols, count ? { count: 'exact' } : undefined)
    .order('played_at', { ascending: false }).order('id').range(from, from + PAGE - 1)
  const [first, { data: decks }, { data: last }, custom] = await Promise.all([
    page(0, true), supabase.from('decks').select('id, name'), supabase.from('deck_last_played').select('deck_id, last_played'), loadCustomTags(supabase),
  ])
  if (first.error) throw first.error
  const more = await Promise.all(Array.from({ length: Math.max(0, Math.ceil((first.count ?? 0) / PAGE) - 1) }, (_, i) => page((i + 1) * PAGE)))
  for (const m of more) if (m.error) throw m.error
  const all = [first, ...more].flatMap((r) => (r.data ?? []) as WeekGame[])

  // deck names (all versions together), most recently played first, as on the Match log
  const deckList = (decks ?? []) as Pick<Deck, 'id' | 'name'>[]
  const deckNames = new Map(deckList.map((d) => [d.id, d.name]))
  const lastPlayed = new Map<string, string>()
  for (const r of last ?? []) {
    const n = deckNames.get(r.deck_id as string)
    if (n && (r.last_played as string) > (lastPlayed.get(n) ?? '')) lastPlayed.set(n, r.last_played as string)
  }
  const names = [...new Set(deckList.map((d) => d.name))]
    .sort((a, b) => (lastPlayed.get(b) ?? '').localeCompare(lastPlayed.get(a) ?? '') || a.localeCompare(b))
  const deck = q.deck && names.includes(q.deck) ? q.deck : ''
  const games = deck ? all.filter((g) => g.deck_id && deckNames.get(g.deck_id) === deck) : all

  const today = dayKey(new Date().toISOString())
  const earliest = games.length ? dayKey(games[games.length - 1].played_at) : null
  const period = resolvePeriod(q, today, earliest)
  const s = periodSummary(games, period.start, period.end, (id) => (id ? deckNames.get(id) ?? null : null), period.baselineFrom)

  return <ReviewView s={s} period={period} book={tagBook(custom)} decks={names} deck={deck} />
}
