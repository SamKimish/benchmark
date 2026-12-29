'use client'
import { useEffect, useState } from 'react'

const SLOTS = 8

/** "abcd efgh" → "ABCD-EFGH" for the usual eight-character codes; anything longer is left as typed. */
function tidy(raw: string) {
  const up = raw.toUpperCase()
  const bare = up.replace(/[^A-Z0-9]/g, '')
  if (bare.length > SLOTS) return up.replace(/\s/g, '')
  return bare.length > 4 ? `${bare.slice(0, 4)}-${bare.slice(4)}` : bare
}

/**
 * The invite code, dealt out as a row of face-down cards that flip face up as you type. The real input
 * sits over the cards (see-through), so typing, pasting, autofill and screen readers all work as normal;
 * the cards only draw what it holds. A code longer than eight characters shows as a plain field.
 */
export default function InviteCards({ defaultValue = '' }: { defaultValue?: string }) {
  const [value, setValue] = useState(() => tidy(defaultValue))
  const bare = value.replace(/-/g, '')
  // until the script runs (or if it never does) it is a plain field, so typing is never invisible
  const [ready, setReady] = useState(false)
  useEffect(() => setReady(true), [])
  const long = !ready || bare.length > SLOTS
  // the cards show the code left to right, so typing always goes on the end (unless it's a plain field)
  const toEnd = (e: React.SyntheticEvent<HTMLInputElement>) => {
    const el = e.currentTarget
    if (!long) requestAnimationFrame(() => el.setSelectionRange(el.value.length, el.value.length))
  }
  return (
    <div className={`invite-cards${long ? ' long' : ''}`}>
      <input id="invite-code" name="code" required value={value} onChange={(e) => setValue(tidy(e.target.value))}
        onFocus={toEnd} onClick={toEnd}
        autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="ABCD-EFGH" aria-describedby="invite-help" />
      <span className="invite-row" aria-hidden>
        {Array.from({ length: SLOTS }, (_, i) => [
          i === 4 && <span key="dash" className="invite-dash" />,
          <span key={i} className={`invite-card${bare[i] ? ' up' : ''}${i === Math.min(bare.length, SLOTS - 1) ? ' next' : ''}`}>
            <span className="invite-back" />
            <span className="invite-face">{bare[i] ?? ''}</span>
          </span>,
        ])}
      </span>
    </div>
  )
}
