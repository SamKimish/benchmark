'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import type { Confidence } from '@/lib/parser'
import type { TagInfo, TagKind } from '@/lib/tags'
import { rejectTag } from '@/app/games/actions'
import TagPill from './TagPill'

/**
 * A game's loss and win reasons, each auto one with how sure the parser is and a one-tap "that's wrong"
 * that takes it off the game and tells the parser it got this one wrong.
 */
export default function HeroTags({ gameId, tags }: {
  gameId: string
  tags: { tag: TagInfo; kind: TagKind; confidence?: Confidence }[]
}) {
  const router = useRouter()
  const [gone, setGone] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [thanks, setThanks] = useState(false)
  const [, start] = useTransition()
  const shown = tags.filter((t) => !gone.includes(`${t.kind}|${t.tag.ref}`))
  if (!shown.length && !thanks) return null

  function wrong(kind: TagKind, ref: string) {
    setGone((g) => [...g, `${kind}|${ref}`])
    setError(null)
    start(async () => {
      const r = await rejectTag(gameId, kind, ref)
      if (r.error) { setGone((g) => g.filter((x) => x !== `${kind}|${ref}`)); setError(r.error); return }
      setThanks(true)
      router.refresh()
    })
  }

  return (
    <div className="hero-tags">
      {shown.map(({ tag, kind, confidence }) => (
        <span key={`${kind}-${tag.ref}`} className="verdict">
          <TagPill tag={tag} kind={kind} confidence={tag.auto ? confidence : undefined} />
          {tag.auto && (
            <button type="button" className="verdict-wrong" onClick={() => wrong(kind, tag.ref)}
              title={`That's wrong: take "${tag.name}" off this game`} aria-label={`That's wrong: take ${tag.name} off this game`}>×</button>
          )}
        </span>
      ))}
      {thanks && <span className="verdict-thanks muted small" role="status">Taken off. Thanks, that helps fix the log reader.</span>}
      {error && <span className="verdict-thanks error small" role="alert">{error}</span>}
    </div>
  )
}
