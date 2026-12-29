import Link from 'next/link'
import Sprites from './Sprites'
import { pct, prettyArch } from '@/lib/format'
import type { TagInfo } from '@/lib/tags'

/** A game as the mat needs it. */
export interface MatGame {
  id: string
  result: 'W' | 'L' | null
  went_first: boolean | null
  opp_archetype: string | null
  deckName: string | null
  deckVersion: string | null
  sprites: string[]
}

const toneOf = (w: number, n: number) => (!n ? '' : w / n >= 0.55 ? ' good' : w / n < 0.45 ? ' bad' : '')
const BENCH = 8   // five show on most screens, all eight on big monitors (globals.css)
const PRIZES = 6

/**
 * The top of Matches, laid out like the playmat a game is played on: the deck you play most sits in the
 * Active spot with your record, the decks you meet most sit on the Bench, your last six games are the
 * Prize cards (a win is a prize taken, face up; a loss stays face down) and the reasons you lost go in
 * the Discard pile. Each zone links down to its full table.
 */
export default function Playmat({ games, losses, lossCount }: {
  games: MatGame[]
  losses: { t: TagInfo; n: number }[]
  lossCount: number
}) {
  const done = games.filter((g) => g.result)
  const wins = (xs: MatGame[]) => xs.filter((g) => g.result === 'W').length
  const first = done.filter((g) => g.went_first === true)
  const second = done.filter((g) => g.went_first === false)

  // the deck in the Active spot: the one played most in view, drawn with its latest sprites
  const byDeck = new Map<string, MatGame[]>()
  for (const g of done) if (g.deckName) byDeck.set(g.deckName, [...(byDeck.get(g.deckName) ?? []), g])
  const main = [...byDeck.entries()].sort((a, b) => b[1].length - a[1].length)[0]
  const onlyDeck = byDeck.size === 1 && main
  const mainSprites = main?.[1].find((g) => g.sprites.length)?.sprites ?? []
  const versions = new Set<string>(main ? main[1].map((g) => g.deckVersion ?? '') : [])
  const version = onlyDeck && versions.size === 1 ? [...versions][0] : ''

  const byOpp = new Map<string, MatGame[]>()
  for (const g of done) byOpp.set(g.opp_archetype ?? '', [...(byOpp.get(g.opp_archetype ?? '') ?? []), g])
  const bench = [...byOpp.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, BENCH)
  const prizes = done.slice(0, PRIZES)
  const taken = wins(prizes)
  const w = wins(done)

  return (
    <section className="mat" aria-label="Summary">
      <div className="zone zone-active">
        <h2 className="zone-label">Active <span>· {onlyDeck ? 'this deck' : 'all your decks'}</span></h2>
        <Link href="#matchups" className={`mat-card active-card${toneOf(w, done.length)}`}>
          <span className="active-sprites">{mainSprites.length ? <Sprites slugs={mainSprites} /> : null}</span>
          <span className="active-name">
            {onlyDeck ? <>{onlyDeck[0]}{version && <span className="ver">{version}</span>}</> : 'All decks'}
          </span>
          {!onlyDeck && main && <span className="active-most">Mostly {main[0]}</span>}
          <span className="active-rate">{pct(w, done.length)}</span>
          <span className="active-sub">{w}–{done.length - w} · {done.length} {done.length === 1 ? 'game' : 'games'}</span>
          <span className="active-order">
            <span>1st <strong>{pct(wins(first), first.length)}</strong></span>
            <span>2nd <strong>{pct(wins(second), second.length)}</strong></span>
          </span>
        </Link>
      </div>

      <div className="zone zone-bench">
        <h2 className="zone-label">Bench <span>· decks you face most</span></h2>
        <ol className="bench">
          {bench.map(([opp, xs]) => (
            <li key={opp}>
              <Link href="#matchups" className={`mat-card bench-card${toneOf(wins(xs), xs.length)}`}>
                <Sprites arch={opp} />
                <span className="bench-name">{prettyArch(opp)}</span>
                <span className="bench-rate">{pct(wins(xs), xs.length)}</span>
                <span className="bench-n">{wins(xs)}–{xs.length - wins(xs)} · {xs.length} {xs.length === 1 ? 'game' : 'games'}</span>
              </Link>
            </li>
          ))}
          {Array.from({ length: Math.max(0, BENCH - bench.length) }, (_, i) => (
            <li key={`empty-${i}`} className="bench-empty" aria-hidden><span>Empty bench spot</span></li>
          ))}
        </ol>
      </div>

      <div className="zone zone-prizes">
        <h2 className="zone-label">Prizes <span>· last {PRIZES} games</span></h2>
        <ol className="prizes">
          {prizes.map((g) => (
            <li key={g.id}>
              <Link href={`/games/${g.id}`} prefetch={false} className={`prize ${g.result === 'W' ? 'taken' : 'down'}`}
                aria-label={`${g.result === 'W' ? 'Win' : 'Loss'} vs ${prettyArch(g.opp_archetype)}`} title={`${g.result === 'W' ? 'Win' : 'Loss'} vs ${prettyArch(g.opp_archetype)}`}>
                {g.result === 'W' ? <><Sprites arch={g.opp_archetype} /><span className="prize-w">W</span></> : <span className="prize-ball" />}
              </Link>
            </li>
          ))}
          {Array.from({ length: Math.max(0, PRIZES - prizes.length) }, (_, i) => <li key={`p-${i}`} className="prize empty" aria-hidden />)}
        </ol>
        <p className="zone-note">{taken} taken, {prizes.length - taken} face down</p>
      </div>

      <div className="zone zone-discard">
        <h2 className="zone-label">Discard <span>· why you lost</span></h2>
        {losses.length ? (
          <ul className="discard">
            {losses.slice(0, 5).map(({ t, n }) => (
              <li key={t.ref}>
                <Link href="#losses" className="discard-card">{t.name} <span>{pct(n, lossCount)}</span></Link>
              </li>
            ))}
          </ul>
        ) : <p className="zone-note">{lossCount ? 'No reasons tagged on your losses yet.' : 'Nothing here: no losses yet.'}</p>}
      </div>
    </section>
  )
}
