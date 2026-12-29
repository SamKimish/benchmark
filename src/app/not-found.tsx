import Link from 'next/link'

export const metadata = { title: 'Page not found · BenchMark' }

/** A missing page, a mistyped address, or a share link that was turned off: Snorlax is in the way. */
export default function NotFound() {
  return (
    <div className="dead-end">
      {/* the tablet ends 22px above the picture's bottom edge: the line runs there, behind Snorlax's paw */}
      <span className="dead-end-art" style={{ '--sink': 22 } as React.CSSProperties}>
        <img src="/header/logout.png" alt="" width={218} height={200} />
      </span>
      <div className="dead-end-text">
        <p className="dead-end-code">404</p>
        <h1>A Snorlax is blocking the way</h1>
        <p className="muted">There&apos;s nothing at this address. The link may be mistyped, or, for a shared game, whoever shared it may have turned the link off.</p>
        <div className="row">
          <Link href="/" className="button">Go to the match log</Link>
        </div>
      </div>
    </div>
  )
}
