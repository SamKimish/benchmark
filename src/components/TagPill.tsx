import type { TagInfo, TagKind } from '@/lib/tags'

/** The little bolt on auto tags: the log reader put it there. */
export function AutoMark({ size = 11 }: { size?: number }) {
  return (
    <svg className="auto-mark" width={size} height={size} viewBox="2 1 20 22" aria-hidden fill="currentColor">
      <path d="M14 1.5L4 13.5h6.5L9 22.5l11-13h-6.8z" />
    </svg>
  )
}

/**
 * A loss or win reason. Colour says which (green right, red wrong); the style says who added it:
 * auto tags are outlined with a bolt, custom tags are solid.
 */
export default function TagPill({ tag, kind, className = '' }: { tag: TagInfo; kind: TagKind; className?: string }) {
  return (
    <span className={`pill ${kind === 'win' ? 'good' : 'bad'} ${tag.auto ? 'auto' : 'custom'} ${className}`.trim()}
      title={tag.auto ? 'Auto tag, found in the game log' : 'Your own tag'}>
      {tag.name}{tag.auto && <AutoMark />}
    </span>
  )
}
