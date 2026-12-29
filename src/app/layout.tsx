import type { Metadata } from 'next'
import Link from 'next/link'
import { Figtree, Jost } from 'next/font/google'
import { currentUser } from '@/lib/supabase/server'
import SiteNav from '@/components/SiteNav'
import './globals.css'

const jost = Jost({ subsets: ['latin'], weight: ['500', '600', '700'], variable: '--font-display' })
const figtree = Figtree({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-body' })

const SITE = 'https://benchmark.kimish.co.uk'

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: 'BenchMark',
  description: 'Upload Pokémon TCG Live game logs and see where games are won and lost.',
  openGraph: { siteName: 'BenchMark', type: 'website', locale: 'en_GB' },
  twitter: { card: 'summary_large_image' },
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { user } = await currentUser()
  return (
    <html lang="en-GB" className={`${jost.variable} ${figtree.variable}`}>
      <body>
        <header className={`site-header${user ? '' : ' signed-out'}`}>
          <div className="site-bar">
            <Link href="/" className="brand" aria-label="BenchMark home">
              <img src="/header/ball.png" alt="" className="brand-ball" />
              <span className="brand-name">BenchMark</span>
            </Link>
            {user && <SiteNav />}
          </div>
        </header>
        <main>{children}</main>
        <footer className="site-footer small muted">
          BenchMark is an unofficial fan tool, not affiliated with Nintendo, The Pokémon Company or Limitless.
          Pokémon names and images belong to their owners. <Link href="/privacy">Privacy</Link>
        </footer>
      </body>
    </html>
  )
}
