'use client'
import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

/** The steps for copying a game's log in TCG Live, written out once so every page says the same. */
export function CopyLogSteps() {
  return (
    <ol className="copy-steps">
      <li>
        <span className="step-n" aria-hidden>1</span>
        <span>When a game ends in TCG Live, press <strong>Battle Log</strong> on the results screen, just above <strong>Continue</strong>.</span>
      </li>
      <li>
        <span className="step-n" aria-hidden>2</span>
        <span>
          Press the <strong>export</strong> button in the top-right corner of the log. It copies the whole log for you (nothing is saved as a file).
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
