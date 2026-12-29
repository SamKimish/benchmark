import Link from 'next/link'
import { prettyArch, shortDate } from '@/lib/format'
import { cardInfo } from '@/lib/cardinfo'
import { knockouts, timeline } from '@/lib/parser/timeline'
import type { ShareSnapshot } from '@/lib/share'
import Sprites from '@/components/Sprites'
import Mon from '@/components/Mon'
import GameLog from '@/components/GameLog'
import TagPill from '@/components/TagPill'

export const resultWord = (r: ShareSnapshot['result']) => (r === 'W' ? 'Win' : r === 'L' ? 'Loss' : 'Unfinished')

function Tile({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'good' | 'bad' }) {
  return (
    <div className={`panel stat game-stat${tone ? ` ${tone}` : ''}`}>
      <div className="stat-label">{label}</div>
      <div className="stat-n">{value}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  )
}

/** One game's breakdown as its player shared it: read-only, and without anything they chose to leave out. */
export default function SharedGameView({ s }: { s: ShareSnapshot }) {
  const st = s.stats
  const tl = timeline(s.log)
  const kos = knockouts(tl)
  const names = new Set<string>(st.opening_hand)
  for (const e of [...tl.setup, ...tl.turns.flatMap((t) => t.events)]) {
    if (e.card) names.add(e.card)
    e.cards.forEach((c) => names.add(c))
  }
  const cards = cardInfo(names, s.decklist)
  const online = st.first_attacker_turn

  return (
    <>
      <p className="muted small shared-note">A game shared from BenchMark, shown from the player’s side. “You” is the player who shared it.</p>
      <div className={`game-hero ${s.result ?? 'none'}`}>
        <div className="hero-side">
          <Sprites slugs={s.my_sprites} arch={s.my_archetype} />
          <span className="hero-deck">{s.deck ? <>{s.deck.name}<span className="ver">{s.deck.version}</span></> : prettyArch(s.my_archetype)}</span>
        </div>
        <div className="hero-mid">
          <div className="hero-result">{resultWord(s.result)}</div>
          <div className="hero-score">{st.prizes_taken}<span>–</span>{st.prizes_given}</div>
          <div className="hero-meta">{shortDate(s.played_at)} · went {st.went_first ? '1st' : '2nd'} · {st.end_reason}</div>
        </div>
        <div className="hero-side opp">
          <Sprites arch={s.opp_archetype} />
          <span className="hero-deck">{prettyArch(s.opp_archetype)}<span className="ver">{s.opponent ?? 'Opponent'}</span></span>
        </div>
      </div>

      {(s.win_tags.length > 0 || s.tags.length > 0) && (
        <div className="hero-tags">
          {s.win_tags.map((t) => <TagPill key={`w-${t.ref}`} tag={t} kind="win" />)}
          {s.tags.map((t) => <TagPill key={`l-${t.ref}`} tag={t} kind="loss" />)}
        </div>
      )}

      <div className="tiles game-tiles">
        <Tile label="First prize" value={st.first_prize === 'Me' ? 'You' : st.first_prize === 'Opponent' ? 'Them' : '–'}
          tone={st.first_prize === 'Me' ? 'good' : st.first_prize === 'Opponent' ? 'bad' : undefined} />
        <Tile label="Attacker online" value={online ? `Turn ${online}` : 'Never'} sub="your turn count"
          tone={online !== null && online <= 2 ? 'good' : online === null || online > 3 ? 'bad' : undefined} />
        <Tile label="Turns" value={`${st.my_turns} · ${st.opp_turns}`} sub="yours · theirs" />
        <Tile label="Mulligans" value={`${st.mulligans} · ${st.opp_mulligans}`} sub="yours · theirs" tone={st.mulligans ? 'bad' : st.opp_mulligans ? 'good' : undefined} />
      </div>

      <div className="game-body">
        <GameLog tl={tl} cards={cards} raw={s.log} />
        <aside className="game-side">
          <div className="panel">
            <h3>Opening hand</h3>
            <div className="hand">
              {st.opening_hand.map((n, i) => {
                const img = cards[n]?.img
                return (
                  <figure key={i} className={n === st.opening_active ? 'active' : ''} title={n}>
                    {img ? <img src={img} alt={n} loading="lazy" /> : <span className="hand-name">{n}</span>}
                    {n === st.opening_active && <figcaption>Active</figcaption>}
                  </figure>
                )
              })}
            </div>
            {!st.opening_hand.length && <p className="muted small">Not in the log.</p>}
          </div>
          <div className="panel">
            <h3>Knockouts</h3>
            {kos.length ? (
              <ol className="kos">
                {kos.map((k, i) => (
                  <li key={i} className={k.who === 'me' ? 'bad' : 'good'}>
                    <span className="muted small ko-turn">T{k.turn}</span>
                    <Mon name={k.mon} />
                    <span className="ko-name">{k.who === 'me' ? 'Your' : 'Their'} {k.mon}</span>
                    {k.score && <span className="score-chip">{k.score[0]}–{k.score[1]}</span>}
                  </li>
                ))}
              </ol>
            ) : <p className="muted small">No Pokémon were Knocked Out.</p>}
          </div>
          <div className="panel">
            <h3>Their Pokémon</h3>
            <div className="their-mons">
              {st.opp_pokemon.map((m) => <span key={m} className="card-chip mon-chip"><Mon name={m} small />{m}</span>)}
            </div>
          </div>
          <div className="panel shared-cta">
            <h3>Track your own games</h3>
            <p className="small">BenchMark reads your TCG Live logs and shows where your games are won and lost.</p>
            <Link href="/login" className="button">Sign in</Link>
          </div>
        </aside>
      </div>
    </>
  )
}
