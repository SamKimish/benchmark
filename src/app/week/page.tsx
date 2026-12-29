import { requireUser } from '@/lib/supabase/server'
import { tagBook } from '@/lib/tags'
import { loadCustomTags } from '@/lib/tag-store'
import { weekStart, weekSummary, type WeekGame } from '@/lib/weekly'
import WeekView from './WeekView'

export const metadata = { title: 'Your week · BenchMark' }

const PAGE = 1000

export default async function Week({ searchParams }: { searchParams: Promise<{ w?: string }> }) {
  const q = await searchParams
  const { supabase } = await requireUser()
  const thisWeek = weekStart(new Date().toISOString())
  const start = q.w && /^\d{4}-\d{2}-\d{2}$/.test(q.w) ? weekStart(`${q.w}T12:00:00Z`) : thisWeek

  const cols = 'played_at, created_at, result, opp_archetype, tags, deck_id, source'
  const page = (from: number, count = false) => supabase.from('games').select(cols, count ? { count: 'exact' } : undefined)
    .order('played_at', { ascending: false }).order('id').range(from, from + PAGE - 1)
  const [first, { data: decks }, custom] = await Promise.all([
    page(0, true), supabase.from('decks').select('id, name'), loadCustomTags(supabase),
  ])
  if (first.error) throw first.error
  const more = await Promise.all(Array.from({ length: Math.max(0, Math.ceil((first.count ?? 0) / PAGE) - 1) }, (_, i) => page((i + 1) * PAGE)))
  for (const m of more) if (m.error) throw m.error
  const games = [first, ...more].flatMap((r) => (r.data ?? []) as WeekGame[])

  const deckNames = new Map((decks ?? []).map((d) => [d.id as string, d.name as string]))
  const s = weekSummary(games, start, (id) => (id ? deckNames.get(id) ?? null : null))

  return <WeekView s={s} book={tagBook(custom)} isThisWeek={start === thisWeek} />
}
