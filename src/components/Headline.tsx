import { weekHeadline, type HeadlineGame } from '@/lib/headline'
import { tagInfo, type TagBook } from '@/lib/tags'
import TagPill from './TagPill'

/** "You're 12–9 in the last 7 days. Most losses: Slow start (4 of 9)." — the line a newcomer reads first. */
export default function Headline({ games, book }: { games: HeadlineGame[]; book: TagBook }) {
  const h = weekHeadline(games)
  if (!h) return null
  const rate = h.wins / h.games
  const tone = rate >= 0.55 ? ' good' : rate < 0.45 ? ' bad' : ''
  const tag = h.topLoss && tagInfo('loss', h.topLoss.ref, book)
  return (
    <p className="headline">
      <span>
        You&apos;re <strong className={`headline-record${tone}`}>{h.wins}–{h.losses}</strong>{' '}
        {h.period === 'week' ? 'in the last 7 days' : `in your last ${h.games} ${h.games === 1 ? 'game' : 'games'}`}.
      </span>
      {tag && h.topLoss && (
        <span className="headline-loss">
          Most losses: <TagPill tag={tag} kind="loss" /> <span className="muted">{h.topLoss.n} of {h.losses}</span>
        </span>
      )}
    </p>
  )
}
