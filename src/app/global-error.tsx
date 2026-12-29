'use client'
import './globals.css'

/** Last resort, for when even the page frame (header and nav) fails to load. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en-GB">
      <body>
        <main>
          <div className="dead-end">
            <span className="dead-end-art"><img src="/header/settings.png" alt="" width={304} height={200} /></span>
            <div className="dead-end-text">
              <p className="dead-end-code">Something went wrong</p>
              <h1>BenchMark didn&apos;t load</h1>
              <p className="muted">Your saved games aren&apos;t affected. It&apos;s usually a dropped connection, so trying again normally works.</p>
              <div className="row">
                <button onClick={reset}>Try again</button>
                <a href="/" className="button secondary">Reload the match log</a>
              </div>
            </div>
          </div>
        </main>
      </body>
    </html>
  )
}
