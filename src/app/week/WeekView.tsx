import Link from 'next/link'
import Icon from '@/components/Icon'
import Sprites from '@/components/Sprites'
import Stat from '@/components/Stat'
import TagPill from '@/components/TagPill'
import { dayParts, pct, prettyArch } from '@/lib/format'
import { tagInfo, type TagBook, type TagInfo } from '@/lib/tags'
import { BASELINE_WEEKS, shiftWeek, type Pattern, type WeekSummary } from '@/lib/weekly'


/** '21 Dec – 27 Dec' */
const range = (start: string, end: string) => `${dayParts(start).date} – ${dayParts(end).date}`

/** "+12 pts" against the weeks before, or "new" for a reason that wasn't there. */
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

/** The weekly summary: the week's record against the weeks before, new loss patterns, and where losses came from. */
export default function WeekView({ s, book, isThisWeek }: { s: WeekSummary; book: TagBook; isThisWeek: boolean }) {
  const start = s.start
  const tag = (ref: string) => tagInfo('loss', ref, book)
  const done = s.record.w + s.record.l
  const beforeN = s.before.w + s.before.l
  const changeRate = done && beforeN ? Math.round(100 * (s.record.w / done - s.before.w / beforeN)) : null

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{isThisWeek ? 'This week' : `Week of ${dayParts(start).date}`}</h1>
          <p className="muted small week-range">{range(s.start, s.end)}{isThisWeek ? ' (so far)' : ''}</p>
        </div>
        <div className="page-actions">
          <Link href={`/week?w=${shiftWeek(start, -1)}`} className="button secondary"><Icon name="back" /> Week before</Link>
          {!isThisWeek && <Link href={`/week?w=${shiftWeek(start, 1)}`} className="button secondary">Week after</Link>}
        </div>
      </div>

      {!done ? (
        <p className="panel">No finished games {isThisWeek ? 'yet this week' : 'that week'}. {isThisWeek && <>Paste a game on the <Link href="/">Match log</Link> and it shows up here.</>}</p>
      ) : (
        <>
          <div className="tiles">
            <Stat label="Record" w={s.record.w} n={done} value={`${s.record.w}–${s.record.l}`} sub={`${pct(s.record.w, done)} win rate`} />
            <Stat label={`The ${BASELINE_WEEKS} weeks before`} w={s.before.w} n={beforeN}
              sub={changeRate === null ? 'no games' : `${s.before.w}–${s.before.l} · ${changeRate >= 0 ? 'up' : 'down'} ${Math.abs(changeRate)} pts this week`} />
            <Stat label="Losses" value={String(s.record.l)} sub={s.untagged ? `${s.untagged} with no reason yet` : 'all have a reason'} />
            <Stat label="Games pasted" value={String(s.pasted)} sub={isThisWeek ? 'this week' : 'that week'} />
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
                    <thead><tr><th>Reason</th><th className="num">Losses</th><th className="num">Share</th><th className="num">vs before</th></tr></thead>
                    <tbody>
                      {s.lossTags.map((r) => {
                        const t = tag(r.tag)
                        return t ? (
                          <tr key={r.tag}>
                            <td><TagPill tag={t} kind="loss" /></td><td className="num">{r.n}</td>
                            <td className="num muted">{Math.round(100 * r.share)}%</td><td className="num"><Change share={r.share} baseline={r.baseline} /></td>
                          </tr>
                        ) : null
                      })}
                    </tbody>
                  </table>
                </div>
              ) : <p className="panel muted">No loss reasons {s.record.l ? 'on these losses yet' : 'this week, as there were no losses'}.</p>}
              <p className="muted small">“vs before” compares each reason’s share of losses with the {BASELINE_WEEKS} weeks before.</p>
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
              {s.byDeck.length > 1 && (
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
