import { notFound } from 'next/navigation'
import { requireUser } from '@/lib/supabase/server'
import { deckGames } from '@/lib/deckgames'
import type { Deck } from '@/lib/types'
import { deckFromGame } from '@/lib/seen-deck'
import DeckEditor from '../DeckEditor'
import DeckStats from '../DeckStats'

export default async function DeckPage({ params, searchParams }: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ game?: string; filed?: string }>
}) {
  const [{ id }, q] = await Promise.all([params, searchParams])
  const { supabase } = await requireUser()
  if (id === 'new') {
    // "Save as deck" on a game page: start from the cards that game's log showed
    if (!q.game) return <DeckEditor />
    const { data: g } = await supabase.from('games').select('id, log, my_archetype, opponent').eq('id', q.game).maybeSingle()
    return <DeckEditor draft={g ? deckFromGame(g) : undefined} />
  }
  const { data } = await supabase.from('decks').select('*').eq('id', id).maybeSingle()
  if (!data) notFound()
  const deck = data as Deck
  // the deck's versions and its games together, rather than one after the other
  const [{ data: line }, games] = await Promise.all([
    supabase.from('decks').select('*').eq('line_id', deck.line_id).order('version_order', { ascending: false }),
    deckGames(supabase, { lineId: deck.line_id }),
  ])
  const versions = (line ?? []) as Deck[]
  const newest = versions[0]
  return (
    <DeckEditor key={deck.id} deck={deck} latest={newest ?? undefined} gameCount={games.length}
      stats={<DeckStats deck={deck} versions={versions} games={games} />}
      notice={q.filed ? `Saved, with ${q.filed} ${q.filed === '1' ? 'game' : 'games'} filed under it` : undefined} />
  )
}
