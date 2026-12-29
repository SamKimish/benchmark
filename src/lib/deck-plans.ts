/** Each deck's main attackers, worked out from the prizes its saved games took (see parser/plan.ts). */
import type { SupabaseClient } from '@supabase/supabase-js'
import { deckAttackers } from './parser/plan'

const PAGE = 1000

/**
 * deck id -> its main attackers, for the given decks. Versions of one deck share a line, and the
 * whole line's games count, so a new version starts with the plan its older lists built up.
 * Decks with too few games to go on are left out (their plan comes from the archetype's name).
 */
export async function attackersByDeck(supabase: SupabaseClient, deckIds: (string | null | undefined)[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>()
  const wanted = [...new Set(deckIds.filter((d): d is string => !!d))]
  if (!wanted.length) return out
  const { data: decks } = await supabase.from('decks').select('id, line_id')
  const lineOf = new Map((decks ?? []).map((d) => [d.id as string, (d.line_id as string | null) ?? (d.id as string)]))
  const lines = new Set(wanted.map((d) => lineOf.get(d)).filter((l): l is string => !!l))
  const inLines = [...lineOf].filter(([, l]) => lines.has(l)).map(([id]) => id)
  if (!inLines.length) return out
  const prizes = new Map<string, Record<string, number>[]>()
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from('games').select('deck_id, prize_takers:stats->prize_takers')
      .in('deck_id', inLines).order('id').range(from, from + PAGE - 1)
    if (error || !data?.length) break
    for (const g of data as { deck_id: string; prize_takers: Record<string, number> | null }[]) {
      const line = lineOf.get(g.deck_id)!
      if (!prizes.has(line)) prizes.set(line, [])
      if (g.prize_takers) prizes.get(line)!.push(g.prize_takers)
    }
    if (data.length < PAGE) break
  }
  for (const d of wanted) {
    const a = deckAttackers(prizes.get(lineOf.get(d) ?? '') ?? [])
    if (a.length) out.set(d, a)
  }
  return out
}
