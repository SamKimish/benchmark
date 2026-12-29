'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import Icon from './Icon'

/**
 * Where the square tablet behind each scene starts and ends, in pixels of its 200px-high artwork, so every
 * tablet is drawn the same height and sits on the red line (whatever pokes out above or below it).
 */
const TABLET: Record<string, [number, number]> = {
  matches: [47, 200], review: [20, 198], decks: [20, 200], tournaments: [50, 198], settings: [27, 200], logout: [18, 178],
}

const ITEMS = [
  { href: '/', label: 'Matches', art: 'matches', match: (p: string) => p === '/' || p.startsWith('/games') || p.startsWith('/upload') },
  { href: '/review', label: 'Review', art: 'review', match: (p: string) => p.startsWith('/review') || p.startsWith('/week') },
  { href: '/decks', label: 'Decks', art: 'decks', match: (p: string) => p.startsWith('/decks') },
  { href: '/tournaments', label: 'Tournaments', art: 'tournaments', match: (p: string) => p.startsWith('/tournaments') },
  { href: '/settings', label: 'Settings', art: 'settings', match: (p: string) => p.startsWith('/settings') },
]

function Art({ name }: { name: string }) {
  const [top, bottom] = TABLET[name] ?? [0, 200]
  return <img className="nav-art" src={`/header/${name}.png`} alt="" style={{ '--top': top, '--bottom': bottom } as React.CSSProperties} />
}

/** The illustrated nav: each item's artwork sits on the red line with its label underneath. */
export default function SiteNav() {
  const path = usePathname()
  return (
    <nav className="site-nav" aria-label="Main">
      {ITEMS.map((it) => (
        <Link key={it.href} href={it.href} className={`nav-item nav-${it.art}${it.match(path) ? ' active' : ''}`}
          aria-current={it.match(path) ? 'page' : undefined}>
          <Art name={it.art} />
          <span className="nav-label">{it.label}</span>
        </Link>
      ))}
      <form action="/auth/signout" method="post" className="nav-item nav-logout">
        <button>
          <Art name="logout" />
          <span className="nav-label">Log out</span>
        </button>
      </form>
      {/* on narrower screens Settings and Log out leave the line and become two small icons in the corner */}
      <div className="nav-utility">
        <Link href="/settings" className={`util-btn${path.startsWith('/settings') ? ' active' : ''}`} title="Settings" aria-label="Settings"><Icon name="gear" size={20} /></Link>
        <form action="/auth/signout" method="post">
          <button className="util-btn" title="Log out" aria-label="Log out"><Icon name="logout" size={20} /></button>
        </form>
      </div>
    </nav>
  )
}
