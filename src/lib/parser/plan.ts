/**
 * A deck's game plan: the Pokémon it wins with, the Basics that start those lines, and the line pieces
 * that are a liability if they get Knocked Out early. Used by the loss tags ("Slow start", "Line KO'd
 * early", "Missed attacks") and the line Basics counts.
 *
 * Plans are worked out for any deck, in this order:
 * 1. a hand-tuned override for the most played decks (OVERRIDES, by archetype key);
 * 2. else the deck's main attackers from its own games: the Pokémon that took most of its prizes;
 * 3. else the Pokémon the archetype is named after.
 * The lines behind the attackers come from the card data (evolves-from.json), so a Stage 2 attacker's
 * Basic and Stage 1 are found without anyone writing them down.
 *
 * Everything here is in slugs ('dragapult', 'starmie-mega'), so 'Dragapult ex' and "N's Zoroark ex"
 * match by their cardSlug.
 */
import EVOLVES_FROM from './evolves-from.json'
import { cardSlug } from './text'

export interface Plan {
  attackers: Set<string>
  lineBasics: Set<string>
  lineEarly: Set<string>
  /** where the attackers came from, for showing how sure the plan is */
  source: 'override' | 'deck' | 'name'
}

interface Override { attackers: string[]; lineBasics?: string[]; lineEarly?: string[] }

const STARMIE_FROSLASS: Override = {
  attackers: ['starmie-mega', 'froslass-mega'],
  // the deck also runs plain Froslass (Snorunt's other Stage 1) as its engine, and losing it early hurts
  lineEarly: ['staryu', 'snorunt', 'froslass'],
}

/**
 * Hand-tuned plans for the top Limitless decks (and Sam's own builds), where the Pokémon a deck is
 * named after aren't all its attackers: Dusknoir, Dudunsparce and Blaziken are support, not the plan.
 * The attackers were checked against who took the prizes in 1,075 ladder games (Dec 2026).
 * Decks left out (Basic Box, Talonflame Dusknoir...) get their plan from their own games instead.
 */
export const OVERRIDES: Record<string, Override> = {
  dragapult: { attackers: ['dragapult'] },
  'dragapult,dusknoir': { attackers: ['dragapult'] },
  'dragapult,dudunsparce': { attackers: ['dragapult'] },
  'dragapult,blaziken': { attackers: ['dragapult'] },
  'starmie-mega,froslass-mega': STARMIE_FROSLASS,
  'starmie-mega,froslass': STARMIE_FROSLASS,
  'rayquaza-mega': { attackers: ['rayquaza-mega'] },
  zoroark: { attackers: ['zoroark'] },
  slowking: { attackers: ['slowking'] },
  'excadrill-mega': { attackers: ['excadrill-mega'] },
  'ogerpon,hydrapple': { attackers: ['ogerpon', 'hydrapple'] },
  alakazam: { attackers: ['alakazam'] },
  'alakazam,dudunsparce': { attackers: ['alakazam'] },
  'lucario-mega': { attackers: ['lucario-mega'] },
  'lucario-mega,hariyama': { attackers: ['lucario-mega', 'hariyama'] },
}

// slug -> the slugs it evolves from, from every printing in the card data
const FROM = new Map<string, Set<string>>()
for (const [name, froms] of Object.entries(EVOLVES_FROM as Record<string, string[]>)) {
  const s = cardSlug(name)
  if (!FROM.has(s)) FROM.set(s, new Set())
  for (const f of froms) if (cardSlug(f) !== s) FROM.get(s)!.add(cardSlug(f))
}

/** Every Pokémon in the lines below `slug`: [Basics, Stage 1s and other pieces in between]. */
function lineOf(slug: string): { basics: Set<string>; between: Set<string> } {
  const basics = new Set<string>(), between = new Set<string>()
  const walk = (s: string, seen: Set<string>) => {
    const from = FROM.get(s)
    if (!from?.size) { if (s !== slug) basics.add(s); return }
    for (const f of from) {
      if (seen.has(f)) continue
      seen.add(f)
      if (FROM.get(f)?.size) between.add(f)
      walk(f, seen)
    }
  }
  walk(slug, new Set([slug]))
  return { basics, between }
}

/** Is this Pokémon a Basic (it evolves from nothing in the card data)? */
export const isBasicMon = (slug: string) => !FROM.get(slug)?.size

/** The plan for a set of attackers: their lines' Basics, and the pre-evolutions that are weak early. */
export function planFromAttackers(attackers: string[], source: Plan['source'], o?: Pick<Override, 'lineBasics' | 'lineEarly'>): Plan {
  const lineBasics = new Set<string>(), lineEarly = new Set<string>()
  for (const a of attackers) {
    const { basics, between } = lineOf(a)
    if (isBasicMon(a)) lineBasics.add(a)   // a Basic attacker starts its own line
    for (const b of basics) { lineBasics.add(b); lineEarly.add(b) }
    for (const b of between) lineEarly.add(b)
  }
  return {
    attackers: new Set(attackers),
    lineBasics: o?.lineBasics ? new Set(o.lineBasics) : lineBasics,
    lineEarly: o?.lineEarly ? new Set(o.lineEarly) : lineEarly,
    source,
  }
}

/** Prizes the deck takes with no attacker of its own: effects, Abilities and the like. */
const NOT_AN_ATTACKER = 'Ability or effect'

/**
 * A deck's main attackers from the prizes its games took: the top prize-taker, plus any other Pokémon
 * that took at least a fifth of the prizes (three at most). Too few prizes to go on gives [].
 * `prizeTakers` is each game's stats.prize_takers.
 */
export function deckAttackers(prizeTakers: (Record<string, number> | null | undefined)[], minPrizes = 12): string[] {
  const by = new Map<string, number>()
  for (const p of prizeTakers)
    for (const [mon, n] of Object.entries(p ?? {}))
      if (mon !== NOT_AN_ATTACKER && n > 0) by.set(cardSlug(mon), (by.get(cardSlug(mon)) ?? 0) + n)
  const total = [...by.values()].reduce((a, b) => a + b, 0)
  if (total < minPrizes) return []
  return [...by.entries()].sort((a, b) => b[1] - a[1])
    .filter(([, n], i) => i === 0 || n / total >= 0.2).slice(0, 3).map(([s]) => s)
}

/**
 * The plan for a deck. `key` is its archetype without the hammer ('dragapult,dusknoir'), `deck` the
 * attackers from its own games (deckAttackers), `inPlay` the Pokémon this game showed.
 */
export function planFor(key: string | null, deck: string[] | undefined, inPlay: string[]): Plan {
  const o = key ? OVERRIDES[key] : undefined
  if (o) return planFromAttackers(o.attackers, 'override', o)
  if (deck?.length) return planFromAttackers(deck, 'deck')
  // named after: the archetype's Pokémon that this game actually showed
  const parts = new Set((key ?? '').split(','))
  const named = [...new Set(inPlay.map(cardSlug))].filter((s) => parts.has(s))
  return planFromAttackers(named, 'name')
}
