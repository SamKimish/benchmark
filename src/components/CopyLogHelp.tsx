'use client'
import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

/** The page with a bulleted list that both TCG Live log buttons are drawn on, with the gap they cut for their badge. */
const PAGE = 'M15.5 13.6V5.5a2.5 2.5 0 0 0-2.5-2.5H6A2.5 2.5 0 0 0 3.5 5.5v13A2.5 2.5 0 0 0 6 21h6.6'

/** TCG Live's log icons, redrawn: the list page with a magnifier (Battle Log) or an arrow (export). */
function LiveIcon({ kind }: { kind: 'log' | 'export' }) {
  return (
    <svg className="live-icon" width="18" height="18" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={PAGE} />
      <path d="M7 7.5h.01M10 7.5h3M7 11h.01M10 11h3M7 14.5h.01M10 14.5h1" />
      {kind === 'log'
        ? <><circle cx="17" cy="17" r="3.2" /><path d="M19.4 19.4L22 22" /></>
        : <path d="M14.5 14.5h3v-2.5l4.5 4.5-4.5 4.5v-2.5h-3z" fill="currentColor" strokeWidth="1.2" />}
    </svg>
  )
}

/** A TCG Live button as it looks in the game, so it's easy to spot on the results screen. */
function LiveButton({ kind, children }: { kind: 'log' | 'export'; children?: ReactNode }) {
  return <span className={`live-btn${children ? '' : ' icon-only'}`}><LiveIcon kind={kind} />{children}</span>
}

/** The steps for copying a game's log in TCG Live, written out once so every page says the same. */
export function CopyLogSteps() {
  return (
    <ol className="copy-steps">
      <li>
        <span className="step-n" aria-hidden>1</span>
        <span>When a game ends in TCG Live, press <LiveButton kind="log">Battle Log</LiveButton> on the results screen, just above <strong>Continue</strong>.</span>
      </li>
      <li>
        <span className="step-n" aria-hidden>2</span>
        <span>
          Press the export button <LiveButton kind="export" /> in the top-right corner of the log. It copies the whole log for you (nothing is saved as a file).
          <span className="muted"> On a computer you can also click in the log and press Ctrl+A, then Ctrl+C.</span>
        </span>
      </li>
      <li>
        <span className="step-n" aria-hidden>3</span>
        <span>Come back here and press <strong>Paste game</strong>, or press <strong>Ctrl+V</strong> anywhere on the Matches page.</span>
      </li>
    </ol>
  )
}

/** A small link that opens the copy-a-log steps in a pop-up. */
export default function CopyLogHelp({ label = 'How to copy a game from TCG Live' }: { label?: string }) {
  const [open, setOpen] = useState(false)
  const onSample = usePathname() === '/sample'
  const close = () => setOpen(false)
  return (
    <>
      <button type="button" className="link help-link" onClick={() => setOpen(true)}>{label}</button>
      {open && (
        <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && close()} onKeyDown={(e) => e.key === 'Escape' && close()}>
          <div className="modal panel copy-help" role="dialog" aria-label="How to copy a game from TCG Live">
            <h2 className="modal-title">Copy a game from TCG Live</h2>
            <CopyLogSteps />
            <p className="small muted">The Battle Log is on the screen at the end of each game, so copy it before you press Continue.</p>
            <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
              {!onSample && <Link href="/sample" className="button secondary" onClick={close}>See a sample game</Link>}
              <button onClick={close} autoFocus>Got it</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
