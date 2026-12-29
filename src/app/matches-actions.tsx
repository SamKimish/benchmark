'use server'
import { requireUser } from '@/lib/supabase/server'
import { dayKey } from '@/lib/format'
import { loadCustomTags } from '@/lib/tag-store'
import { tagBook } from '@/lib/tags'
import { hideOpponent } from '@/lib/privacy'
import MatchRows, { ROW_COLUMNS, type Row, type RowDeck } from './MatchRows'

const DAY = /^\d{4}-\d{2}-\d{2}$/

/** One day's games on the match log (a UK calendar day), drawn on the server, for a day opened from further down the page. */
export async function dayMatches(day: string, deckIds: string[] | null) {
  if (!DAY.test(day)) throw new Error('bad day')
  const { supabase, user } = await requireUser()
  // a UK day always sits inside this UTC window; the exact edges are trimmed below
  const from = new Date(Date.parse(`${day}T00:00:00Z`) - 2 * 3600e3).toISOString()
  const to = new Date(Date.parse(`${day}T00:00:00Z`) + 26 * 3600e3).toISOString()
  let q = supabase.from('games').select(ROW_COLUMNS).gte('played_at', from).lt('played_at', to).order('played_at', { ascending: false })
  if (deckIds) q = q.in('deck_id', deckIds.length ? deckIds : ['00000000-0000-0000-0000-000000000000'])
  const [{ data, error }, { data: decks }, custom] = await Promise.all([q, supabase.from('decks').select('id, name, version, archetype, sprites'), loadCustomTags(supabase)])
  if (error) throw error
  const rows = (data as unknown as Row[]).filter((r) => dayKey(r.played_at) === day).map((r) => hideOpponent(r, user.hideOpponentNames))
  return <MatchRows rows={rows} decks={new Map(((decks ?? []) as RowDeck[]).map((d) => [d.id, d]))} book={tagBook(custom)} />
}
