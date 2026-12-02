'use client'
import { useEffect, useRef, useState } from 'react'
import Pokeball from '@/components/Pokeball'
import { dayMatches } from './matches-actions'

/**
 * An older day on the match log. Its games are only fetched when it is opened (or hovered, so the click
 * feels instant), which keeps the page small however many games are saved. `sig` changes when one of the
 * day's games is edited or deleted, so a day that is already open fetches its games again.
 */
export default function LazyDay({ day, deckIds, sig, summary }: {
  day: string; deckIds: string[] | null; sig: string; summary: React.ReactNode
}) {
  const [rows, setRows] = useState<React.ReactNode>(null)
  const [error, setError] = useState(false)
  const loaded = useRef<string | null>(null)   // the sig of the games on show, or being fetched

  const load = () => {
    if (loaded.current === sig) return
    loaded.current = sig
    setError(false)
    dayMatches(day, deckIds).then(setRows, () => { loaded.current = null; setError(true) })
  }
  // an edit elsewhere on the page changed this day: refresh it if it has been opened
  useEffect(() => { if (loaded.current && loaded.current !== sig) load() })

  return (
    <details className="day" onToggle={(e) => { if (e.currentTarget.open) load() }}>
      <summary onPointerEnter={load} onFocus={load}>{summary}</summary>
      {rows ?? (error
        ? <p className="muted small day-loading">Couldn&apos;t load these games. Close and open the day to try again.</p>
        : <p className="day-loading"><Pokeball size={24} label="Loading games…" /></p>)}
    </details>
  )
}
