import Link from 'next/link'
import Icon from '@/components/Icon'
import Sprites from '@/components/Sprites'
import Stat from '@/components/Stat'
import TagPill from '@/components/TagPill'
import { dayParts, pct, prettyArch } from '@/lib/format'
import { tagInfo, type TagBook, type TagInfo } from '@/lib/tags'
import type { Pattern, WeekSummary } from '@/lib/weekly'
import type { Period } from '@/lib/period'
import PeriodPicker from './PeriodPicker'

/** "+12 pts" against the stretch before, or "new" for a reason that wasn't there. */
function Change({ share, baseline }: { share: number; baseline: number | null }) {
  if (baseline === null) return <span className="muted">–</span>
  if (!baseline) return <span className="week-change up">new</span>
  const d = Math.round(100 * (share - baseline))
  if (Math.abs(d) < 5) return <span className="muted">usual</span>
  return <span className={`week-change ${d > 0 ? 'up' : 'down'}`}>{d > 0 ? '+' : '−'}{Math.abs(d)} pts</span>
}

function PatternCard({ p, tag }: { p: Pattern; tag: TagInfo }) {
  return (
    <li className="panel week-pattern">
      {p.opp && <Sprites arch={p.opp} />}
      <div>
        <div className="week-pattern-head">
          <strong>{p.hits} of your last {p.of} losses</strong>{p.opp ? <> vs {prettyArch(p.opp)}</> : null}: <TagPill tag={tag} kind="loss" />
        </div>
        <div className="muted small">
          {p.before.hits ? `Before that, ${p.before.hits} of ${p.before.of} (${pct(p.before.hits, p.before.of)}).` : `None of the ${p.before.of} losses before that.`}
        </div>
      </div>
    </li>
  )
}

/**
 * Where a period's losses came from: its record against the stretch before, new loss patterns, loss reasons and
 * how usual they are, and the record by opponent deck and by your deck. Any period, all decks or one.
 */
export default function ReviewView({ s, period, book, decks, deck }: { s: WeekSummary; period: Period; book: TagBook; decks: string[]; deck: string }) {
  const tag = (ref: string) => tagInfo('loss', ref, book)
  const done = s.record.w + s.record.l
  const beforeN = s.before.w + s.before.l
  const changeRate = done && beforeN ? Math.round(100 * (s.record.w / done - s.before.w / beforeN)) : null
  const page = (at: string) => `/review?p=${period.kind}&at=${at}${deck ? `&deck=${encodeURIComponent(deck)}` : ''}`
  const unit = period.kind === 'month' ? 'Month' : 'Week'
  const here = period.current ? 'so far' : 'in this period'

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{period.title}{deck && <span className="review-deck"> · {deck}</span>}</h1>
          <p className="muted small week-range">{period.dates}{period.current && period.kind !== 'all' ? ' (so far)' : ''}</p>
        </div>
        {(period.prev || period.next) && (
          <div className="page-actions">
            {period.prev && <Link href={page(period.prev)} className="button secondary"><Icon name="back" /> {unit} before</Link>}
            {period.next && <Link href={page(period.next)} className="button secondary">{unit} after</Link>}
          </div>
        )}
      </div>
      <PeriodPicker period={period} decks={decks} deck={deck} />

      {!done ? (
        <p className="panel">No finished games {deck ? `with ${deck} ` : ''}in this period. {period.current && <>Paste a game on the <Link href="/">Match log</Link> and it shows up here.</>}</p>
      ) : (
        <>
          <div className="tiles">
            <Stat label="Record" w={s.record.w} n={done} value={`${s.record.w}–${s.record.l}`} sub={`${pct(s.record.w, done)} win rate`} />
            {period.beforeLabel && (
              <Stat label={period.beforeLabel} w={s.before.w} n={beforeN}
                sub={changeRate === null ? 'no games' : `${s.before.w}–${s.before.l} · ${changeRate >= 0 ? 'up' : 'down'} ${Math.abs(changeRate)} pts now`} />
            )}
            <Stat label="Losses" value={String(s.record.l)} sub={s.untagged ? `${s.untagged} with no reason yet` : 'all have a reason'} />
            <Stat label="Games pasted" value={String(s.pasted)} sub={here} />
          </div>

          {s.patterns.length > 0 && (
            <>
              <h2 className="section-head">New loss patterns</h2>
              <ul className="week-patterns">
                {s.patterns.map((p) => { const t = tag(p.tag); return t ? <PatternCard key={`${p.opp}-${p.tag}`} p={p} tag={t} /> : null })}
              </ul>
            </>
          )}

          <div className="grid2">
            <div>
              <h2 className="section-head">Where your losses came from</h2>
              {s.lossTags.length ? (
                <div className="table-wrap">
                  <table className="data">
                    <thead><tr><th>Reason</th><th className="num">Losses</th><th className="num">Share</th>{period.beforeLabel && <th className="num">vs before</th>}</tr></thead>
                    <tbody>
                      {s.lossTags.map((r) => {
                        const t = tag(r.tag)
                        return t ? (
                          <tr key={r.tag}>
                            <td><TagPill tag={t} kind="loss" /></td><td className="num">{r.n}</td>
                            <td className="num muted">{Math.round(100 * r.share)}%</td>{period.beforeLabel && <td className="num"><Change share={r.share} baseline={r.baseline} /></td>}
                          </tr>
                        ) : null
                      })}
                    </tbody>
                  </table>
                </div>
              ) : <p className="panel muted">No loss reasons {s.record.l ? 'on these losses yet' : 'here, as there were no losses'}.</p>}
              {period.beforeLabel && <p className="muted small">“vs before” compares each reason’s share of losses with {period.beforeLabel.replace(/^The/, 'the').toLowerCase()}.</p>}
            </div>
            <div>
              <h2 className="section-head">By opponent deck</h2>
              <div className="table-wrap">
                <table className="data">
                  <thead><tr><th>Opponent deck</th><th className="num">Record</th><th>Most common loss</th></tr></thead>
                  <tbody>
                    {s.byOpp.map((o) => {
                      const t = o.topTag ? tag(o.topTag) : null
                      return (
                        <tr key={o.opp ?? ''}>
                          <td><span className="opp-cell"><Sprites arch={o.opp} /><span>{prettyArch(o.opp)}</span></span></td>
                          <td className="num"><strong>{o.w}–{o.l}</strong></td>
                          <td>{t ? <TagPill tag={t} kind="loss" /> : <span className="muted">–</span>}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              {!deck && s.byDeck.length > 1 && (
                <>
                  <h2 className="section-head">By your deck</h2>
                  <div className="table-wrap">
                    <table className="data">
                      <thead><tr><th>Deck</th><th className="num">Record</th><th className="num">Win rate</th></tr></thead>
                      <tbody>
                        {s.byDeck.map((d) => (
                          <tr key={d.deck ?? ''}><td>{d.deck ?? 'No deck'}</td><td className="num">{d.w}–{d.l}</td><td className="num">{pct(d.w, d.w + d.l)}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </div>
        </>
      )}
    </>
  )
}
