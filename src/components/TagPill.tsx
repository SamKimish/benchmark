import type { TagInfo, TagKind } from '@/lib/tags'
import type { Confidence } from '@/lib/parser'

/** The little bolt on auto tags: the log reader put it there. */
export function AutoMark({ size = 11 }: { size?: number }) {
  return (
    <svg className="auto-mark" width={size} height={size} viewBox="2 1 20 22" aria-hidden fill="currentColor">
      <path d="M14 1.5L4 13.5h6.5L9 22.5l11-13h-6.8z" />
    </svg>
  )
}

const SURE_TEXT: Record<Confidence, string> = {
  high: 'found in the game log',
  medium: 'fairly sure: the log shows it happened, not that it decided the game',
  low: "a guess: nothing clearer was found in the log",
}

/**
 * A loss or win reason. Colour says which (green right, red wrong); the style says who added it:
 * auto tags are outlined with a bolt, custom tags are solid. An auto tag the parser isn't sure of has a
 * dashed outline, and a guess also a question mark.
 */
export default function TagPill({ tag, kind, className = '', confidence }: { tag: TagInfo; kind: TagKind; className?: string; confidence?: Confidence }) {
  const sure = tag.auto && confidence && confidence !== 'high' ? ` conf-${confidence}` : ''
  return (
    <span className={`pill ${kind === 'win' ? 'good' : 'bad'} ${tag.auto ? 'auto' : 'custom'}${sure} ${className}`.trim()}
      title={tag.auto ? `Auto tag, ${SURE_TEXT[confidence ?? 'high']}` : 'Your own tag'}>
      {tag.name}{tag.auto && confidence === 'low' && <span className="conf-q" aria-label="(a guess)">?</span>}{tag.auto && <AutoMark />}
    </span>
  )
}
