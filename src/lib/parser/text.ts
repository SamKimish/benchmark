/** Helpers shared by the log parser. */

export const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Line endings to \n, newer "Turn # 3 - Name's Turn" headers to the older "Name's Turn",
 * and fill in the "[playerName]'s Turn" headers some TCG Live exports have. */
export function normalize(raw: string): string {
  const lines = decodeEntities(raw).replace(/\r\n/g, '\n').replace(/\r/g, '').split('\n')
  for (let i = 0; i < lines.length; i++) {
    lines[i] = lines[i].replace(/^Turn # \d+ - (?=.+'s Turn$)/, '')
    if (lines[i] === "[playerName]'s Turn") {
      const nxt = lines.slice(i + 1).find((l) => l.trim()) ?? ''
      const m = nxt.match(/^(\S+?)(?:'s)? /)
      if (m) lines[i] = `${m[1]}'s Turn`
    }
  }
  return lines.join('\n')
}

/** Logs copied out of a web page can arrive HTML-escaped ("Rosa&#39;s Encouragement"). */
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
function decodeEntities(s: string): string {
  if (!s.includes('&')) return s
  return s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(amp|lt|gt|quot|apos|nbsp));/gi, (all, dec, hex, name) =>
    dec ? String.fromCodePoint(Number(dec)) : hex ? String.fromCodePoint(parseInt(hex, 16)) : ENTITIES[name.toLowerCase()] ?? all)
}

/**
 * The line that ends the game ("Opponent took all of their Prize cards. Alpakamelon wins."). Usually the last
 * line, but effects can still fire after it (Boomerang Energy reattaching itself), so take the last "wins." line
 * and fall back to the last line for logs that stop before the result.
 */
export function endLineOf(lines: string[]): string {
  const nonEmpty = lines.filter((l) => l.trim())
  for (let i = nonEmpty.length - 1; i >= 0; i--) if (/^[^-\s].*\S+ wins\.?$/.test(nonEmpty[i])) return nonEmpty[i]
  return nonEmpty[nonEmpty.length - 1] ?? ''
}

export const splitCards = (s: string) => s.split(',').map((c) => c.trim()).filter(Boolean)

/** The player who exported the log: TCG Live only lists the exporter's own opening hand. */
export function detectMe(text: string): string | null {
  const lines = text.split('\n')
  let me: string | null = null
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^(\S+) drew 7 cards for the opening hand/)
    if (!m) continue
    for (let j = i + 1; j < Math.min(i + 4, lines.length); j++) {
      if (lines[j].trim().startsWith('•')) me = m[1]
      if (/^\S+ drew 7 cards/.test(lines[j])) break
    }
  }
  return me
}

const REGIONS: Record<string, string> = { Alolan: 'alola', Galarian: 'galar', Hisuian: 'hisui', Paldean: 'paldea' }

/**
 * Limitless-style slug for a Pokémon name: 'Meowth ex' -> 'meowth', 'Mega Starmie ex' -> 'starmie-mega',
 * "Team Rocket's Spidops" -> 'spidops', 'Hisuian Zoroark' -> 'zoroark-hisui', 'Wellspring Mask Ogerpon ex' -> 'ogerpon-wellspring'.
 */
export function cardSlug(name: string | null | undefined): string {
  let n = (name ?? '').replace(/^(?:Team Rocket's|\S+'s) /, '')
  n = n.replace(/ ex$| V$| VSTAR$/, '')
  let suffix = ''
  const mega = n.startsWith('Mega ')
  if (mega) { n = n.slice(5); suffix = '-mega' }
  const region = n.match(/^(\w+) /)
  if (region && REGIONS[region[1]]) { n = n.slice(region[0].length); suffix += '-' + REGIONS[region[1]] }
  const mask = n.match(/^(\w+) Mask (Ogerpon)$/)
  if (mask) { n = mask[2]; if (mask[1] !== 'Teal') suffix += '-' + mask[1].toLowerCase() }
  n = n.replace(/ ?♀$/, '-f').replace(/ ?♂$/, '-m')   // Nidoran♀ -> nidoran-f, as Limitless names it
  n = n.toLowerCase().replace(/é/g, 'e').replace(/[^a-z0-9 -]/g, '').trim().replace(/ /g, '-')
  return n + suffix
}

/** The trainer a Pokémon belongs to, as a slug: "Steven's Metagross ex" -> 'stevens', "Team Rocket's Spidops" -> 'team-rockets'. */
export function ownerSlug(name: string | null | undefined): string | null {
  const m = (name ?? '').match(/^(Team Rocket's|\S+'s) /)
  return m ? m[1].toLowerCase().replace(/[^a-z ]/g, '').replace(/ /g, '-') : null
}

/**
 * A slug that keeps the trainer, for the decks Limitless tells apart only by it: "Steven's Metagross ex"
 * -> 'stevens-metagross', a different deck from plain Metagross.
 */
export const ownedSlug = (name: string | null | undefined) => {
  const owner = ownerSlug(name)
  return owner ? `${owner}-${cardSlug(name)}` : cardSlug(name)
}

/** Trainers whose Pokémon have their own cards; an owned slug starts with one of these. */
const OWNERS = ['acerolas', 'arvens', 'biancas', 'brocks', 'cynthias', 'erikas', 'ethans', 'hops', 'ionos', 'iriss',
  'janines', 'larrys', 'lillies', 'marnies', 'mistys', 'ns', 'rosas', 'stevens', 'team-rockets', 'wallys']
const OWNED = new RegExp(`^(?:${OWNERS.join('|')})-(?=[a-z])`)
/** The Pokémon in an owned slug: 'stevens-metagross' -> 'metagross'. */
export const unowned = (slug: string) => slug.replace(OWNED, '')
