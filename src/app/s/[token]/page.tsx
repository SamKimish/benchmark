import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { prettyArch } from '@/lib/format'
import SharedGameView, { resultWord } from './SharedGameView'
import { loadShare as load, myDeck } from './load'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const r = await load((await params).token)
  if (!r) return { title: 'Shared game · BenchMark', robots: { index: false, follow: false } }
  const s = r.snap
  const title = `${resultWord(s.result)} ${s.stats.prizes_taken}–${s.stats.prizes_given}: ${myDeck(s)} vs ${prettyArch(s.opp_archetype)}`
  const why = (s.result === 'L' ? s.tags : s.win_tags).map((t) => t.name).slice(0, 3).join(', ')
  const description = `A Pokémon TCG Live game on BenchMark${why ? `. ${s.result === 'L' ? 'Loss reasons' : 'Win reasons'}: ${why}` : ''}.`
  return { title: `${title} · BenchMark`, description, robots: { index: false, follow: false }, openGraph: { title, description, siteName: 'BenchMark' }, twitter: { card: 'summary_large_image', title, description } }
}

/** A shared game page. */
export default async function SharedGame({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const r = await load(token)
  if (!r) notFound()
  await r.supabase.rpc('count_share_view', { share_token: token })
  return <SharedGameView s={r.snap} />
}
