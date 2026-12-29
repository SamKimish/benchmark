'use client'
import Link from 'next/link'
import { useEffect } from 'react'

/**
 * Any page that fails to load, such as when the database can't be reached. The games themselves are fine, so the
 * page says so and offers to try again.
 */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error) }, [error])
  return (
    <div className="dead-end">
      <span className="dead-end-art"><img src="/header/settings.png" alt="" width={304} height={200} /></span>
      <div className="dead-end-text">
        <p className="dead-end-code">Something went wrong</p>
        <h1>This page didn&apos;t load</h1>
        <p className="muted">BenchMark couldn&apos;t fetch what this page needs. Your saved games aren&apos;t affected. It&apos;s usually a dropped connection, so trying again normally works.</p>
        <div className="row">
          <button onClick={reset}>Try again</button>
          <Link href="/" className="button secondary">Go to the match log</Link>
        </div>
        {error.digest && <p className="small muted">Error reference: <code>{error.digest}</code></p>}
      </div>
    </div>
  )
}
