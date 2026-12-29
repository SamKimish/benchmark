'use client'
import { useState, useTransition } from 'react'
import Icon from './Icon'
import { shareGame, unshareGame, type ShareState } from '@/app/games/share-actions'

/**
 * The Share button on a game page, and the pop-up behind it: make a link anyone can open, copy it, choose
 * whether it shows the opponent's name (off unless turned on), and take it down again.
 */
export default function ShareGame({ gameId, initial }: { gameId: string; initial: ShareState | null }) {
  const [open, setOpen] = useState(false)
  const [share, setShare] = useState(initial)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [busy, start] = useTransition()
  const url = share ? `${typeof window === 'undefined' ? '' : window.location.origin}/s/${share.token}` : ''

  const run = (fn: () => Promise<{ share?: ShareState; error?: string }>, after?: (s: ShareState | null) => void) =>
    start(async () => {
      setError('')
      const r = await fn()
      if (r.error) return setError(r.error)
      setShare(r.share ?? null)
      after?.(r.share ?? null)
    })
  const copy = (u: string) => navigator.clipboard.writeText(u).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000) }, () => {})

  return (
    <>
      <button type="button" className="secondary share-open" onClick={() => setOpen(true)}>
        <Icon name="link" /> {share ? 'Shared' : 'Share'}
      </button>
      {open && (
        <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)} onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
          <div className="modal panel share-modal" role="dialog" aria-label="Share this game">
            <h2 className="modal-title">Share this game</h2>
            {!share ? (
              <>
                <p className="small">Make a link to this game’s breakdown: the timeline, knockouts and why it was won or lost. Anyone with the link can open it, without signing in.</p>
                <p className="small muted">Your opponent’s name is replaced with “Opponent”. Your notes and your other games aren’t included.</p>
                <div className="row">
                  <button type="button" disabled={busy} onClick={() => run(() => shareGame(gameId, false), (s) => s && copy(`${window.location.origin}/s/${s.token}`))}>
                    <Icon name="link" /> {busy ? 'Making link…' : 'Make link'}
                  </button>
                  <button type="button" className="secondary" onClick={() => setOpen(false)}>Cancel</button>
                </div>
              </>
            ) : (
              <>
                <div className="share-url">
                  <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label="Share link" />
                  <button type="button" onClick={() => copy(url)}><Icon name={copied ? 'check' : 'paste'} /> {copied ? 'Copied' : 'Copy'}</button>
                </div>
                <label className="share-check">
                  <input type="checkbox" checked={share.showOpponent} disabled={busy}
                    onChange={(e) => { const on = e.currentTarget.checked; run(() => shareGame(gameId, on)) }} />
                  Show my opponent’s TCG Live name
                </label>
                <p className="small muted">
                  The link shows the game as it is now. If you edit the game, press <strong>Update link</strong> to refresh it.
                  {share.views ? ` Opened ${share.views} ${share.views === 1 ? 'time' : 'times'}.` : ''}
                </p>
                <div className="row">
                  <button type="button" className="secondary" disabled={busy} onClick={() => run(() => shareGame(gameId, share.showOpponent))}>Update link</button>
                  <a className="button secondary" href={url} target="_blank" rel="noreferrer"><Icon name="external" /> Open</a>
                  <button type="button" className="danger" disabled={busy}
                    onClick={() => run(async () => { const r = await unshareGame(gameId); return r.error ? r : {} })}>Stop sharing</button>
                  <button type="button" className="secondary" onClick={() => setOpen(false)}>Done</button>
                </div>
              </>
            )}
            {error && <p className="error">{error}</p>}
          </div>
        </div>
      )}
    </>
  )
}
