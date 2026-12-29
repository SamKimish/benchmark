import { ImageResponse } from 'next/og'
import { OG, OG_SIZE, artFit, ogArt, ogFonts } from '@/lib/og'

export const alt = 'BenchMark: see where your Pokémon TCG Live games are won and lost'
export const size = OG_SIZE
export const contentType = 'image/png'

const TILES = [
  { art: 'matches', label: 'Matches', color: '#e8604c' },
  { art: 'review', label: 'Review', color: '#00b79e' },
  { art: 'decks', label: 'Decks', color: '#1f7fb5' },
  { art: 'tournaments', label: 'Tournaments', color: '#f35f46' },
]

/** The site's preview card: the BenchMark name, what it does, and the four nav scenes standing on the red line. */
export default async function Image() {
  const [fonts, ball, ...arts] = await Promise.all([ogFonts(), ogArt('ball'), ...TILES.map((t) => ogArt(t.art))])
  const tablet = 148   // every tablet this high, as in the nav; the tallest-tablet scene (Tournaments) stays at its own size
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: OG.bg, fontFamily: 'Jost', color: OG.ink }}>
        <div style={{ display: 'flex', flexDirection: 'column', background: '#fff', padding: '64px 72px 0', borderBottom: `10px solid ${OG.red}` }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
            <img src={ball} width={96} height={97} alt="" />
            <div style={{ fontSize: 96, fontWeight: 700, letterSpacing: -3, lineHeight: 1 }}>BenchMark</div>
          </div>
          <div style={{ fontSize: 38, fontWeight: 600, color: OG.muted, marginTop: 18, lineHeight: 1.2 }}>
            See where your Pokémon TCG Live games are won and lost.
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end', marginTop: 36 }}>
            {TILES.map((t, i) => {
              const f = artFit(t.art, tablet)
              return (
                <div key={t.art} style={{ flex: 1, display: 'flex', justifyContent: 'center' }}>
                  <img src={arts[i]} alt="" width={f.width} height={f.height} style={{ marginBottom: -f.sink }} />
                </div>
              )
            })}
          </div>
        </div>
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', padding: '0 72px' }}>
          {TILES.map((t) => (
            <div key={t.art} style={{ flex: 1, display: 'flex', justifyContent: 'center', fontSize: 38, fontWeight: 700, color: t.color, textTransform: 'uppercase', letterSpacing: -0.5 }}>{t.label}</div>
          ))}
        </div>
      </div>
    ),
    { ...size, fonts },
  )
}
