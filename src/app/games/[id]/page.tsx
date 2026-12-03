import { notFound } from 'next/navigation'
import { requireUser } from '@/lib/supabase/server'
import { knownTags, tagBook } from '@/lib/tags'
import { loadCustomTags, loadTagUsage } from '@/lib/tag-store'
import type { Deck, Game } from '@/lib/types'
import GameView from './GameView'

export default async function GamePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { supabase } = await requireUser()
  const [{ data: g }, { data: decks }, custom, usage] = await Promise.all([
    supabase.from('games').select('*').eq('id', id).maybeSingle(),
    supabase.from('decks').select('*').order('name').order('version_order', { ascending: false }),
    loadCustomTags(supabase), loadTagUsage(supabase),
  ])
  if (!g) notFound()
  return <GameView game={g as Game} decks={decks as Deck[]} knownTags={knownTags(usage, custom)} book={tagBook(custom)} />
}

