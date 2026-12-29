'use client'
import { useState } from 'react'

/** A small button that copies some text and says so for a moment. */
export default function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false)
  return (
    <button type="button" className="secondary small-btn" onClick={() => navigator.clipboard.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 2000) })}>
      {done ? 'Copied' : label}
    </button>
  )
}
