'use server'
import { revalidatePath } from 'next/cache'
import { requireUser } from '@/lib/supabase/server'
import { newShareToken, shareSnapshot } from '@/lib/share'
import { tagBook } from '@/lib/tags'
import { loadCustomTags } from '@/lib/tag-store'
import type { Deck, Game } from '@/lib/types'

export interface ShareState { token: string; showOpponent: boolean; views: number }

/**
 * Turn on (or refresh) the share link for one of your games. The page it serves is a snapshot taken now,
 * so later edits to the game show on the link the next time it's saved here.
 */
export async function shareGame(gameId: string, showOpponent = false): Promise<{ share?: ShareState; error?: string }> {
  const { supabase } = await requireUser()
  const [{ data: game }, { data: existing }, custom] = await Promise.all([
    supabase.from('games').select('*').eq('id', gameId).maybeSingle(),
    supabase.from('game_shares').select('token, views').eq('game_id', gameId).maybeSingle(),
    loadCustomTags(supabase),
  ])
  if (!game) return { error: 'That game no longer exists.' }
  const g = game as Game
  const { data: deck } = g.deck_id ? await supabase.from('decks').select('*').eq('id', g.deck_id).maybeSingle() : { data: null }
  const snapshot = shareSnapshot(g, (deck ?? undefined) as Deck | undefined, tagBook(custom), showOpponent)
  const row = { show_opponent: showOpponent, snapshot, updated_at: new Date().toISOString() }
  const { error } = existing
    ? await supabase.from('game_shares').update(row).eq('game_id', gameId)
    : await supabase.from('game_shares').insert({ ...row, game_id: gameId, token: newShareToken() })
  if (error) return { error: error.message }
  const { data: saved } = await supabase.from('game_shares').select('token, show_opponent, views').eq('game_id', gameId).single()
  revalidatePath(`/games/${gameId}`)
  return { share: { token: saved!.token, showOpponent: saved!.show_opponent, views: saved!.views } }
}

/** Take a game's share link down. Anyone who opens it afterwards sees "not found". */
export async function unshareGame(gameId: string): Promise<{ error?: string }> {
  const { supabase } = await requireUser()
  const { error } = await supabase.from('game_shares').delete().eq('game_id', gameId)
  if (error) return { error: error.message }
  revalidatePath(`/games/${gameId}`)
  return {}
}
