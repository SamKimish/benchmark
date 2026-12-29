import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

/** Social preview images (Open Graph / Twitter): 1200x630, drawn with Clint's artwork on the red line like the site header. */
export const OG_SIZE = { width: 1200, height: 630 }

const root = process.cwd()

export async function ogFonts() {
  const [semi, bold] = await Promise.all([
    readFile(join(root, 'src/assets/og/Jost-600.ttf')),
    readFile(join(root, 'src/assets/og/Jost-700.ttf')),
  ])
  return [
    { name: 'Jost', data: semi, weight: 600 as const, style: 'normal' as const },
    { name: 'Jost', data: bold, weight: 700 as const, style: 'normal' as const },
  ]
}

/** One of the header pictures as a data URL, with its natural size (they are all 200px high). */
export async function ogArt(name: string) {
  const buf = await readFile(join(root, 'public/header', `${name}.png`))
  return `data:image/png;base64,${buf.toString('base64')}`
}

/**
 * Header art widths at their natural 200px height, and where each picture's tablet starts and ends (SiteNav's
 * TABLET), so a card can draw every tablet the same height on the red line, as the nav does.
 */
export const ART: Record<string, { w: number; top: number; bottom: number }> = {
  matches: { w: 262, top: 47, bottom: 200 }, review: { w: 304, top: 20, bottom: 198 },
  decks: { w: 376, top: 20, bottom: 200 }, tournaments: { w: 255, top: 50, bottom: 198 },
}

/** Size and offset for a scene whose tablet should be `tablet` px high with its foot on the line. */
export function artFit(name: string, tablet: number) {
  const a = ART[name]
  const scale = tablet / (a.bottom - a.top)
  return { width: Math.round(a.w * scale), height: Math.round(200 * scale), sink: Math.round((200 - a.bottom) * scale) }
}

export const OG = { ink: '#1b1f2a', muted: '#5d6475', bg: '#f6f7fb', red: '#d6342c', win: '#1f8a4c', loss: '#b3261e', winRow: '#d3f5e2', lossRow: '#fbdcdc' }
