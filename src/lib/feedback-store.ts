import type { SupabaseClient } from '@supabase/supabase-js'
import { learnedDecks } from './feedback'

/** The opponent decks this player has taught the parser (none if the feedback table isn't there yet). */
export async function loadLearnedDecks(supabase: SupabaseClient): Promise<Map<string, string>> {
  const { data } = await supabase.from('parser_feedback').select('kind, guess, correction').eq('kind', 'opp_deck')
  return learnedDecks(data ?? [])
}
