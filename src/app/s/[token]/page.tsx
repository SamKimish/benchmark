import type { Metadata } from 'next'
import { cache } from 'react'
import { notFound } from 'next/navigation'
import { createClient } from '@supabase/supabase-js'
import { prettyArch } from '@/lib/format'
import type { ShareSnapshot } from '@/lib/share'
import SharedGameView, { resultWord } from './SharedGameView'

export const dynamic = 'force-dynamic'

/** A shared game, read with the public key through the one function that serves share links. */
const load = cache(async (token: string) => {
  if (!/^[\w-]{20,64}$/.test(token)) return null
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data, error } = await supabase.rpc('shared_game', { share_token: token })
  if (error || !data) return null
  return { supabase, snap: (data as { snapshot: ShareSnapshot }).snapshot }
})

const myDeck = (s: ShareSnapshot) => (s.deck ? s.deck.name : prettyArch(s.my_archetype))

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const r = await load((await params).token)
  if (!r) return { title: 'Shared game · BenchMark', robots: { index: false, follow: false } }
  const s = r.snap
  const title = `${resultWord(s.result)} ${s.stats.prizes_taken}–${s.stats.prizes_given}: ${myDeck(s)} vs ${prettyArch(s.opp_archetype)}`
  const why = (s.result === 'L' ? s.tags : s.win_tags).map((t) => t.name).slice(0, 3).join(', ')
  const description = `A Pokémon TCG Live game on BenchMark${why ? `. ${s.result === 'L' ? 'Loss reasons' : 'Win reasons'}: ${why}` : ''}.`
  return { title: `${title} · BenchMark`, description, robots: { index: false, follow: false }, openGraph: { title, description, siteName: 'BenchMark' } }
}

/** A shared game page. */
export default async function SharedGame({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const r = await load(token)
  if (!r) notFound()
  await r.supabase.rpc('count_share_view', { share_token: token })
  return <SharedGameView s={r.snap} />
}
