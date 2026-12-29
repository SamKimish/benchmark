'use client'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { PERIODS, type Period, type PeriodKind } from '@/lib/period'

/** Period and deck for the Review page. Changing either loads the page for it; custom dates show two date boxes. */
export default function PeriodPicker({ period, decks, deck }: { period: Period; decks: string[]; deck: string }) {
  const router = useRouter()
  const [kind, setKind] = useState<PeriodKind>(period.kind)
  const [from, setFrom] = useState(period.start)
  const [to, setTo] = useState(period.end)
  const go = (next: { p?: PeriodKind; deck?: string; from?: string; to?: string }) => {
    const p = next.p ?? kind
    const u = new URLSearchParams({ p })
    if (p === 'custom') { u.set('from', next.from ?? from); u.set('to', next.to ?? to) }
    const d = next.deck ?? deck
    if (d) u.set('deck', d)
    router.push(`/review?${u}`)
  }
  return (
    <form className="row filters review-filters" onSubmit={(e) => { e.preventDefault(); go({}) }}>
      <label>Period
        <select value={kind} onChange={(e) => { const p = e.currentTarget.value as PeriodKind; setKind(p); go({ p }) }}>
          {PERIODS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
        </select>
      </label>
      {kind === 'custom' && (
        <>
          <label>From<input type="date" value={from} max={to} onChange={(e) => { setFrom(e.currentTarget.value); if (e.currentTarget.value) go({ from: e.currentTarget.value }) }} /></label>
          <label>To<input type="date" value={to} min={from} onChange={(e) => { setTo(e.currentTarget.value); if (e.currentTarget.value) go({ to: e.currentTarget.value }) }} /></label>
        </>
      )}
      <label>Deck
        <select value={deck} onChange={(e) => go({ deck: e.currentTarget.value })}>
          <option value="">All decks</option>
          {decks.map((n) => <option key={n}>{n}</option>)}
        </select>
      </label>
    </form>
  )
}
