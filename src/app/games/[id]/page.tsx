import { notFound } from 'next/navigation'
import { requireUser } from '@/lib/supabase/server'
import { knownTags, tagBook } from '@/lib/tags'
import { loadCustomTags, loadTagUsage } from '@/lib/tag-store'
import type { Deck, Game } from '@/lib/types'
import GameView from './GameView'
import { maskName } from '@/lib/privacy'

export default async function GamePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { supabase, user } = await requireUser()
  const [{ data: g }, { data: decks }, custom, usage] = await Promise.all([
    supabase.from('games').select('*').eq('id', id).maybeSingle(),
    supabase.from('decks').select('*').order('name').order('version_order', { ascending: false }),
    loadCustomTags(supabase), loadTagUsage(supabase),
  ])
  if (!g) notFound()
  // with names hidden, the opponent's username is taken out of the log itself, so the timeline and raw log never show it
  const game = user.hideOpponentNames ? { ...g, log: maskName(g.log, g.opponent), opponent: null } : g
  return <GameView game={game as Game} decks={decks as Deck[]} knownTags={knownTags(usage, custom)} book={tagBook(custom)} />
}

