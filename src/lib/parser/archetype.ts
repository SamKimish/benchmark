/**
 * Guess a deck's archetype from the Pokémon it put into play, as a Limitless-style slug
 * ('dragapult,dusknoir'). A known archetype matches when each of its Pokémon showed up, or a
 * Pokémon that evolves into it did (a game can end before Dreepy becomes Dragapult). The match
 * with the most evidence wins, then the most common one.
 */
import { cardSlug, ownedSlug, ownerSlug } from './text'
import { ARCHETYPES, EVOLUTIONS } from './archetypes'

// Pokémon that turn up in many decks as support, so they never name a deck on their own
const SUPPORT = new Set([
  'fezandipiti', 'meowth', 'clefairy', 'squawkabilly', 'latias', 'budew', 'shaymin', 'mew', 'iron-thorns',
  'bloodmoon-ursaluna', 'pecharunt', 'munkidori', 'dudunsparce', 'dunsparce', 'fan-rotom', 'lumineon', 'tatsugiri',
  'psyduck', 'moltres', 'chi-yu', 'hawlucha', 'kyurem', 'ogerpon-cornerstone', 'duskull', 'dusclops', 'hoothoot',
  'noctowl', 'pikipek', 'trumbeak', 'toucannon', 'lunatone', 'solrock', 'genesect', 'drilbur', 'fan-rotom',
])

const next = new Map<string, string[]>()
for (const [a, b] of EVOLUTIONS) {
  for (const slug of ownerSlug(a) && ownerSlug(b) ? [cardSlug, ownedSlug] : [cardSlug]) {
    const [x, y] = [slug(a), slug(b)]
    if (x !== y) next.set(x, [...(next.get(x) ?? []), y])
  }
}
function descendants(slug: string, out = new Set<string>()): Set<string> {
  for (const d of next.get(slug) ?? []) if (!out.has(d)) { out.add(d); descendants(d, out) }
  return out
}

export type Confidence = 'high' | 'medium' | 'low'

/** A deck guess and how sure the parser is of it. */
export interface ArchetypeGuess {
  slug: string | null
  /**
   * high: every Pokémon the archetype is named after was seen in play and nothing else came close;
   * medium: a known archetype, but part of it was only implied (a Dreepy that never became Dragapult) or a
   * rival archetype fitted nearly as well; low: no known archetype fitted, so the deck is named after the
   * last Pokémon line seen, or too little of the deck was seen to tell.
   */
  confidence: Confidence
}

export function detectArchetype(pokemon: string[]): string | null {
  return guessArchetype(pokemon).slug
}

export function guessArchetype(pokemon: string[]): ArchetypeGuess {
  // both 'metagross' and 'stevens-metagross' for Steven's Metagross ex, so Steven's Metagross can be told
  // apart from Metagross while the owner doesn't matter to any other deck
  const seen = new Set(pokemon.flatMap((p) => [cardSlug(p), ownedSlug(p)]))
  const implied = new Set<string>()
  for (const s of seen) for (const d of descendants(s)) if (!seen.has(d)) implied.add(d)
  const scored: { slug: string; score: number; evidence: number; direct: boolean }[] = []
  for (const [slug, prior] of ARCHETYPES) {
    let evidence = 0, direct = true
    for (const p of slug.split(',')) {
      const w = seen.has(p) ? 1 : implied.has(p) ? 0.6 : 0
      if (!w) { evidence = 0; break }
      if (w < 1 && !SUPPORT.has(p)) direct = false
      evidence += w * (SUPPORT.has(p) ? 0.01 : 1)
    }
    if (!evidence) continue
    scored.push({ slug, score: evidence * 1000 + prior, evidence, direct })
  }
  scored.sort((a, b) => b.score - a.score)
  const best = scored[0]
  const distinct = new Set(pokemon.map(cardSlug).filter((p) => !SUPPORT.has(p))).size
  if (best) {
    // a rival that isn't just a smaller part of the winner ('dragapult' under 'dragapult,dusknoir')
    const parts = new Set(best.slug.split(','))
    const rival = scored.slice(1).find((r) => !r.slug.split(',').every((p) => parts.has(p)))
    const close = !!rival && rival.evidence >= best.evidence - 0.5
    const confidence: Confidence = best.evidence < 0.6 || distinct === 0 ? 'low'
      : best.direct && !close ? 'high' : 'medium'
    return { slug: best.slug, confidence }
  }
  // nothing known: name it after the last non-support Pokémon line we saw
  const last = [...pokemon].reverse().map(cardSlug).find((p) => !SUPPORT.has(p))
  if (!last) return { slug: null, confidence: 'low' }
  const tops = [...descendants(last)].filter((d) => !next.has(d))
  return { slug: tops.length === 1 ? tops[0] : last, confidence: 'low' }
}

/** Crushing Hammer counts as part of a deck, the way Training Court splits Hammer Pult from Straight Pult. */
export const HAMMER = 'crushing-hammer'
export const withHammer = (key: string) => (key.split(',').includes(HAMMER) ? key : `${key},${HAMMER}`)
/** The deck's Pokémon without the hammer: 'dragapult,crushing-hammer' is 'dragapult'. */
export const baseArchetype = (key: string | null | undefined) =>
  key ? key.split(',').filter((p) => p !== HAMMER).join(',') || null : null
export const isHammer = (key: string | null | undefined) => !!key && key.split(',').includes(HAMMER)
