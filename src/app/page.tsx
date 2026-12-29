import Link from 'next/link'
import Icon from '@/components/Icon'
import { requireUser } from '@/lib/supabase/server'
import { dayKey, dayParts, pct, prettyArch } from '@/lib/format'
import Sprites from '@/components/Sprites'
import QuickPaste from '@/components/QuickPaste'
import Headline from '@/components/Headline'
import { CopyLogSteps } from '@/components/CopyLogHelp'
import { MatchEditor } from '@/components/MatchEditor'
import Reanalyse from '@/components/Reanalyse'
import Stat from '@/components/Stat'
import { knownTags as knownTagsOf, tagBook, tagInfo, type TagKind } from '@/lib/tags'
import { loadCustomTags, loadTagUsage } from '@/lib/tag-store'
import TagPill from '@/components/TagPill'
import { PARSER_VERSION } from '@/lib/games'
import type { Deck } from '@/lib/types'
import { hideOpponent } from '@/lib/privacy'
import MatchRows, { mySprites, ROW_COLUMNS, type Row } from './MatchRows'
import LazyDay from './LazyDay'

/** PostgREST hands back at most this many rows a request. */
const PAGE = 1000
/** Days whose games are drawn with the page; the rest are fetched when opened, so the page stays small. */
const EAGER_GAMES = 40

/** A short fingerprint of what a day's rows show, so an open older day knows to fetch them again after an edit. */
function signature(xs: Row[]) {
  let h = 5381
  const s = xs.map((r) => [r.id, r.result, r.deck_id, r.opp_archetype, r.tags.join(','), r.win_tags.join(','), r.my_sprites.join(',')].join(':')).join('|')
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}

/** ' good' / ' bad' for a win rate worth colouring, the same thresholds as the stat tiles. */
const tone = (w: number, n: number) => (!n ? '' : w / n >= 0.55 ? ' good' : w / n < 0.45 ? ' bad' : '')

/** A share of games as a number with a slim bar behind it. */
function Share({ n, of, kind }: { n: number; of: number; kind: 'good' | 'bad' }) {
  return (
    <span className={`share ${kind}`}>
      <span className="share-bar" aria-hidden><span style={{ width: `${of ? Math.round((100 * n) / of) : 0}%` }} /></span>
      <span className="share-n">{pct(n, of)}</span>
    </span>
  )
}

export default async function MatchLog({ searchParams }: { searchParams: Promise<{ deck?: string; v?: string }> }) {
  const q = await searchParams
  const { supabase, user } = await requireUser()
  // everything the page needs is asked for at once; only a deck-name filter has to wait for the decks
  const decksQ = supabase.from('decks').select('*').order('name').order('version_order')
  const lastQ = supabase.from('deck_last_played').select('deck_id, last_played')
  const outdatedQ = supabase.from('games').select('id', { count: 'exact', head: true }).lt('parser_version', PARSER_VERSION)
  const deckRes = q.deck && !q.v ? await decksQ : null
  const versionIds = (d: Deck[]) => d.filter((x) => x.name === q.deck).map((x) => x.id)
  const ids = q.v ? [q.v] : q.deck ? versionIds((deckRes?.data ?? []) as Deck[]) : null
  const page = (from: number, count = false) => {
    let query = supabase.from('games').select(ROW_COLUMNS, count ? { count: 'exact' } : undefined)
      .order('played_at', { ascending: false }).order('id').range(from, from + PAGE - 1)
    if (ids) query = query.in('deck_id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000'])
    return query
  }
  // the first two pages together (most logs fit), then any more in parallel once the total is known
  const [{ data: deckData }, { data: last }, { count: outdated }, p0, p1, custom, usage] = await Promise.all([
    deckRes ?? decksQ, lastQ, outdatedQ, page(0, true), page(PAGE), loadCustomTags(supabase), loadTagUsage(supabase),
  ])
  if (p0.error) throw p0.error
  if (p1.error) throw p1.error
  const total = p0.count ?? 0
  const more = await Promise.all(Array.from({ length: Math.max(0, Math.ceil(total / PAGE) - 2) }, (_, i) => page((i + 2) * PAGE)))
  for (const m of more) if (m.error) throw m.error
  const rows = [p0, p1, ...more].flatMap((r) => r.data as unknown as Row[]).map((r) => hideOpponent(r, user.hideOpponentNames))

  const decks = (deckData ?? []) as Deck[]
  const deckById = new Map(decks.map((d) => [d.id, d]))
  // decks listed by when they were last played, newest first; never-played decks last
  const deckLastPlayed: Record<string, string> = Object.fromEntries((last ?? []).map((r) => [r.deck_id as string, r.last_played as string]))
  const lastPlayed = new Map<string, string>()
  for (const d of decks) {
    const at = deckLastPlayed[d.id]
    if (at && at > (lastPlayed.get(d.name) ?? '')) lastPlayed.set(d.name, at)
  }
  const names = [...new Set(decks.map((d) => d.name))]
    .sort((a, b) => (lastPlayed.get(b) ?? '').localeCompare(lastPlayed.get(a) ?? '') || a.localeCompare(b))
  const versions = decks.filter((d) => d.name === q.deck)

  const done = rows.filter((r) => r.result)
  const wins = (xs: Row[]) => xs.filter((r) => r.result === 'W').length
  const first = done.filter((r) => r.went_first === true)
  const second = done.filter((r) => r.went_first === false)

  const byOpp = new Map<string, Row[]>()
  for (const r of done) byOpp.set(r.opp_archetype ?? '', [...(byOpp.get(r.opp_archetype ?? '') ?? []), r])
  const matchups = [...byOpp.entries()].sort((a, b) => b[1].length - a[1].length)
  const tagCounts = new Map<string, number>()
  for (const r of done) if (r.result === 'L') for (const t of r.tags) tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1)
  const losses = done.length - wins(done)
  const winCounts = new Map<string, number>()
  for (const r of done) if (r.result === 'W') for (const t of r.win_tags) winCounts.set(t, (winCounts.get(t) ?? 0) + 1)

  // reasons for the edit pop-up, most used first
  const knownTags = knownTagsOf(usage, custom)
  const book = tagBook(custom)
  // a reason as counted above, drawn as its pill (a deleted custom tag isn't drawn)
  const counted = (kind: TagKind, counts: Map<string, number>) =>
    [...counts.entries()].flatMap(([ref, n]) => { const t = tagInfo(kind, ref, book); return t ? [{ t, n }] : [] }).sort((a, b) => b.n - a.n)
  const deck = (r: Row) => (r.deck_id ? deckById.get(r.deck_id) : undefined)
  const days: [string, Row[]][] = []
  for (const r of rows) {
    const d = dayKey(r.played_at)
    if (days.at(-1)?.[0] === d) days.at(-1)![1].push(r)
    else days.push([d, [r]])
  }

  return (
    <>
      <div className="page-head">
        <h1>Match log</h1>
        <div className="page-actions">
          <QuickPaste decks={decks} lastPlayed={deckLastPlayed} knownTags={knownTags} hideNames={user.hideOpponentNames} />
          <Link href="/upload" className="button secondary"><Icon name="import" /> Upload files</Link>
        </div>
      </div>
      <form className="row filters" method="get">
        <label>Deck
          <select name="deck" defaultValue={q.deck ?? ''}>
            <option value="">All decks</option>
            {names.map((n) => <option key={n}>{n}</option>)}
          </select>
        </label>
        {q.deck && versions.length > 1 && (
          <label>Version
            <select name="v" defaultValue={q.v ?? ''}>
              <option value="">All versions</option>
              {versions.map((d) => <option key={d.id} value={d.id}>{d.version || 'Unnamed'}</option>)}
            </select>
          </label>
        )}
        <button className="secondary">Show</button>
      </form>

      {!rows.length ? (
        q.deck ? <p className="panel">No games with this deck yet.</p> : (
          <section className="panel first-run">
            <h2 className="first-run-title">Paste your first game</h2>
            <p className="muted">Benchmark reads a TCG Live game log and shows you why you won or lost: the turn your attacker came online, every knockout, and what went wrong. No deck to set up first.</p>
            <CopyLogSteps />
            <div className="row first-run-actions">
              <Link href="/sample" className="button secondary">See a sample game first</Link>
              <span className="muted small">Got old logs saved as files? <Link href="/upload">Upload them</Link>.</span>
            </div>
          </section>
        )
      ) : (
        <>
          <Headline games={rows} book={book} />
          <div className="tiles">
            <Stat label="Games" value={String(rows.length)} sub={`${wins(done)} W · ${done.length - wins(done)} L`} />
            <Stat label="Win rate" w={wins(done)} n={done.length} />
            <Stat label="Going 1st" w={wins(first)} n={first.length} />
            <Stat label="Going 2nd" w={wins(second)} n={second.length} />
          </div>

          <h2 className="section-head">Matches <span className="section-meta">{days.length} {days.length === 1 ? 'day' : 'days'}</span></h2>
          <Reanalyse outdated={outdated ?? 0} />
          <MatchEditor decks={decks} knownTags={knownTags}>
          {(() => {
            let shown = 0
            return days.map(([day, xs], i) => {
              const w = wins(xs), l = xs.filter((r) => r.result === 'L').length
              const decksPlayed = [...new Map(xs.map((r) => mySprites(r, deck(r))).filter((x) => x.length).map((x) => [x.join(','), x])).values()].slice(0, 2)
              const { weekday, date } = dayParts(day)
              const summary = (
                <>
                  <span className="day-date"><span className="day-wd">{weekday}</span><span className="day-dm">{date}</span></span>
                  <span className="day-decks">{decksPlayed.map((k) => <span key={k.join(',')} className="deck-chip"><Sprites slugs={k} /></span>)}</span>
                  <span className={`day-record${tone(w, w + l)}`}><strong>{w}–{l}</strong><span className="day-n">{xs.length} {xs.length === 1 ? 'game' : 'games'}</span></span>
                  <span className="chevron" aria-hidden><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg></span>
                </>
              )
              const eager = i === 0 || shown < EAGER_GAMES
              shown += xs.length
              return eager ? (
                <details key={day} className="day" open={i === 0}>
                  <summary>{summary}</summary>
                  <MatchRows rows={xs} decks={deckById} book={book} />
                </details>
              ) : <LazyDay key={day} day={day} deckIds={ids} sig={signature(xs)} summary={summary} />
            })
          })()}
          </MatchEditor>

          <div className="grid2">
            <div>
              <h2 className="section-head">Matchups <span className="section-meta">{matchups.length} decks faced</span></h2>
              <div className="table-wrap">
                <table className="data">
                  <thead><tr><th>Opponent deck</th><th className="num">Games</th><th className="num">Win rate</th><th className="num">1st</th><th className="num">2nd</th></tr></thead>
                  <tbody>
                    {matchups.map(([opp, xs]) => {
                      const f = xs.filter((r) => r.went_first === true), s = xs.filter((r) => r.went_first === false)
                      return (
                        <tr key={opp}>
                          <td><span className="opp-cell"><Sprites arch={opp} /><span>{prettyArch(opp)}</span></span></td>
                          <td className="num">{xs.length}</td>
                          <td className={`num rate${tone(wins(xs), xs.length)}`}><strong>{pct(wins(xs), xs.length)}</strong></td>
                          <td className="num muted">{pct(wins(f), f.length)}</td><td className="num muted">{pct(wins(s), s.length)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            <div>
              <h2 className="section-head">What went wrong in losses</h2>
              <div className="table-wrap">
                <table className="data">
                  <thead><tr><th>Reason</th><th className="num">Losses</th><th className="share-col">Share</th></tr></thead>
                  <tbody>
                    {counted('loss', tagCounts).map(({ t, n }) => (
                      <tr key={t.ref}><td><TagPill tag={t} kind="loss" /></td><td className="num">{n}</td><td><Share n={n} of={losses} kind="bad" /></td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <h2 className="section-head">What went right in wins</h2>
              <div className="table-wrap">
                <table className="data">
                  <thead><tr><th>Reason</th><th className="num">Wins</th><th className="share-col">Share</th></tr></thead>
                  <tbody>
                    {counted('win', winCounts).map(({ t, n }) => (
                      <tr key={t.ref}><td><TagPill tag={t} kind="win" /></td><td className="num">{n}</td><td><Share n={n} of={wins(done)} kind="good" /></td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  )
}
