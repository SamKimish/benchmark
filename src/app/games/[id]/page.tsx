import { notFound } from 'next/navigation'
import { requireUser } from '@/lib/supabase/server'
import { knownTags, tagBook } from '@/lib/tags'
import { loadCustomTags, loadTagUsage } from '@/lib/tag-store'
import type { Deck, Game } from '@/lib/types'
import ShareGame from '@/components/ShareGame'
import GameView from './GameView'
import { maskName } from '@/lib/privacy'

export default async function GamePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { supabase, user } = await requireUser()
  const [{ data: g }, { data: decks }, custom, usage, { data: share }] = await Promise.all([
    supabase.from('games').select('*').eq('id', id).maybeSingle(),
    supabase.from('decks').select('*').order('name').order('version_order', { ascending: false }),
    loadCustomTags(supabase), loadTagUsage(supabase),
    supabase.from('game_shares').select('token, show_opponent, views').eq('game_id', id).maybeSingle(),
  ])
  if (!g) notFound()
  // with names hidden, the opponent's username is taken out of the log itself, so the timeline and raw log never show it
  const game = user.hideOpponentNames ? { ...g, log: maskName(g.log, g.opponent), opponent: null } : g
  return (
    <div className="game-page">
      <div className="game-share">
        <ShareGame gameId={id} initial={share ? { token: share.token, showOpponent: share.show_opponent, views: share.views } : null} />
      </div>
      <GameView game={game as Game} decks={decks as Deck[]} knownTags={knownTags(usage, custom)} book={tagBook(custom)} />
    </div>
  )
}

