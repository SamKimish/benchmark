import { ImageResponse } from 'next/og'
import { prettyArch } from '@/lib/format'
import { OG, OG_SIZE, artFit, ogArt, ogFonts } from '@/lib/og'
import { loadShare, myDeck } from './load'
import { resultWord } from './SharedGameView'

export const alt = 'A Pokémon TCG Live game shared from BenchMark'
export const size = OG_SIZE
export const contentType = 'image/png'

/**
 * A shared game's preview card, styled like its row in the match log: green for a win, red for a loss, the
 * prize score big, the two decks, and the reasons it was won or lost. Pikachu (the Matches scene) stands on the
 * red line along the bottom. An unknown or revoked link gets the plain BenchMark card.
 */
export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const [fonts, ball, pikachu, r] = await Promise.all([ogFonts(), ogArt('ball'), ogArt('matches'), loadShare(token)])
  const s = r?.snap
  const tone = s?.result === 'W' ? { row: OG.winRow, ink: OG.win } : s?.result === 'L' ? { row: OG.lossRow, ink: OG.loss } : { row: '#eef0f6', ink: OG.muted }
  const reasons = s ? (s.result === 'L' ? s.tags : s.win_tags).map((t) => t.name).slice(0, 3) : []
  const art = artFit('matches', 153)   // Pikachu's tablet is 153px of its 200px picture: drawn at its own size
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: '#fff', fontFamily: 'Jost', color: OG.ink }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', background: tone.row, padding: '0 72px' }}>
          {s ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 28 }}>
                <div style={{ fontSize: 56, fontWeight: 700, color: tone.ink, textTransform: 'uppercase' }}>{resultWord(s.result)}</div>
                <div style={{ fontSize: 150, fontWeight: 700, lineHeight: 1, letterSpacing: -4 }}>{`${s.stats.prizes_taken}–${s.stats.prizes_given}`}</div>
              </div>
              <div style={{ display: 'flex', fontSize: 46, fontWeight: 600, marginTop: 8, lineHeight: 1.15, maxWidth: 820 }}>
                {`${myDeck(s)} vs ${prettyArch(s.opp_archetype)}`}
              </div>
              {reasons.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginTop: 26, maxWidth: 820 }}>
                  {reasons.map((n) => (
                    <div key={n} style={{ display: 'flex', fontSize: 28, fontWeight: 600, color: tone.ink, background: '#fff', border: `3px solid ${tone.ink}`, borderRadius: 99, padding: '4px 20px' }}>{n}</div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div style={{ fontSize: 60, fontWeight: 700 }}>A shared Pokémon TCG Live game</div>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', padding: '0 72px', borderTop: `10px solid ${OG.red}`, height: 120, position: 'relative' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, alignSelf: 'center' }}>
            <img src={ball} width={56} height={57} alt="" />
            <div style={{ fontSize: 50, fontWeight: 700, letterSpacing: -1.5 }}>BenchMark</div>
          </div>
          <img src={pikachu} alt="" width={art.width} height={art.height} style={{ position: 'absolute', right: 72, bottom: 120 - art.sink }} />
        </div>
      </div>
    ),
    { ...size, fonts },
  )
}
