import Link from 'next/link'
import Sprites from '@/components/Sprites'
import { RowActions } from '@/components/MatchEditor'
import { prettyArch, timeOnly } from '@/lib/format'
import { gameSprites } from '@/lib/archetypes'
import type { Deck } from '@/lib/types'

export interface Row {
  id: string
  played_at: string
  deck_id: string | null
  my_sprites: string[]
  my_archetype: string | null
  result: 'W' | 'L' | null
  went_first: boolean | null
  opp_archetype: string | null
  opponent: string | null
  tags: string[]
  win_tags: string[]
  end_reason: string | null
  prizes_taken: number
  prizes_given: number
}

/** The columns a match row needs; `stats` is only reached into for the prize count. */
export const ROW_COLUMNS = 'id, played_at, deck_id, my_sprites, my_archetype, result, went_first, opp_archetype, opponent, tags, win_tags, end_reason, prizes_taken:stats->prizes_taken, prizes_given:stats->prizes_given'

/** The decks a set of rows needs, keyed by id, slimmed to what a row draws (no decklists). */
export type RowDeck = Pick<Deck, 'id' | 'name' | 'version' | 'archetype' | 'sprites'>

export const mySprites = (r: Row, deck: RowDeck | undefined) => gameSprites(r, deck)

/** One day's games on the match log. */
export default function MatchRows({ rows, decks }: { rows: Row[]; decks: Map<string, RowDeck> }) {
  return (
    <ul className="matches">
      {rows.map((r) => {
        const deck = r.deck_id ? decks.get(r.deck_id) : undefined
        return (
          <li key={r.id} className="match-row">
            <Link href={`/games/${r.id}`} prefetch={false} className={`match ${r.result ?? 'none'}`}>
              <Sprites slugs={mySprites(r, deck)} />
              <span className="match-main">
                <strong>{r.result === 'W' ? 'Win' : r.result === 'L' ? 'Loss' : 'Unknown'} vs {prettyArch(r.opp_archetype)}</strong>
                <span className="match-meta">
                  <span className="muted">{timeOnly(r.played_at)}</span>
                  {deck ? <span className="deck-name">{deck.name}{deck.version && <span className="ver">{deck.version}</span>}</span> : <span className="muted">No deck</span>}
                  <span className="muted">prizes {r.prizes_taken}–{r.prizes_given}</span>
                </span>
              </span>
              <span className="match-tags">
                {r.win_tags.map((t) => <span key={`w-${t}`} className="pill good">{t}</span>)}
                {r.tags.map((t) => <span key={`l-${t}`} className="pill bad">{t}</span>)}
              </span>
              <span className="match-order">{r.went_first === null ? '–' : r.went_first ? '1st' : '2nd'}</span>
              <Sprites arch={r.opp_archetype} />
            </Link>
            <RowActions row={{
              id: r.id, deck_id: r.deck_id, opp_archetype: r.opp_archetype, result: r.result, tags: r.tags, win_tags: r.win_tags,
              went_first: r.went_first, opponent: r.opponent, prizes_taken: r.prizes_taken, prizes_given: r.prizes_given,
            }} />
          </li>
        )
      })}
    </ul>
  )
}
