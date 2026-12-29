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

/**
 * `attacks` counts the attacks each of the player's Pokémon made. A deck is named after what it attacks with:
 * when one Pokémon made most of the attacks (two or more) and the best match by Pokémon seen doesn't include
 * it, an archetype that does is used instead, or else an ex or Mega that
 * did the attacking names the deck itself ('gardevoir-mega': N's Zoroark only drew cards on the Bench).
 */
export function guessArchetype(pokemon: string[], attacks: Record<string, number> = {}): ArchetypeGuess {
  const { ranked, ...guess } = guessFromPokemon(pokemon)
  const [main, n] = Object.entries(attacks).sort((a, b) => b[1] - a[1])[0] ?? []
  const total = Object.values(attacks).reduce((a, b) => a + b, 0)
  if (!main || n < 2 || n * 2 < total) return guess
  const mainSlugs = [cardSlug(main), ownedSlug(main)]
  if (SUPPORT.has(mainSlugs[0])) return guess
  // the attacker counts as part of a deck it evolves into (a Zorua attacking for a Zoroark deck)
  // and a Mega counts as its regular form (Greninja attacking for a Mega Greninja deck)
  const base = mainSlugs[0].replace(/-mega$/, '')
  const line = new Set([...mainSlugs, base, `${base}-mega`, ...descendants(mainSlugs[0])])
  const has = (slug: string | null) => !!slug && slug.split(',').some((p) => line.has(p))
  if (has(guess.slug)) return guess
  // only when the deck it was named after hardly attacked: a tech attacker doesn't rename the deck
  const named = new Set(guess.slug?.split(',') ?? [])
  const namedAttacks = Object.entries(attacks).filter(([m]) => named.has(cardSlug(m)) || named.has(ownedSlug(m))).reduce((a, [, k]) => a + k, 0)
  if (namedAttacks * 2 >= n) return guess
  const alt = ranked.find((r) => has(r.slug))
  if (alt) return { slug: alt.slug, confidence: 'medium' }
  // no known deck has it: an ex or Mega doing the attacking is the deck ('gardevoir-mega'); a single-prize
  // attacker could as well be a tech, so the guess stands, though less sure
  if (!/ ex$|^Mega /.test(main)) return { slug: guess.slug, confidence: guess.confidence === 'high' ? 'medium' : guess.confidence }
  return { slug: mainSlugs[0], confidence: 'medium' }
}

function guessFromPokemon(pokemon: string[]): ArchetypeGuess & { ranked: { slug: string }[] } {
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
    return { slug: best.slug, confidence, ranked: scored }
  }
  // nothing known: name it after the last non-support Pokémon line we saw
  const last = [...pokemon].reverse().map(cardSlug).find((p) => !SUPPORT.has(p))
  if (!last) return { slug: null, confidence: 'low', ranked: [] }
  const tops = [...descendants(last)].filter((d) => !next.has(d))
  return { slug: tops.length === 1 ? tops[0] : last, confidence: 'low', ranked: [] }
}

/** Crushing Hammer counts as part of a deck, the way Training Court splits Hammer Pult from Straight Pult. */
export const HAMMER = 'crushing-hammer'
export const withHammer = (key: string) => (key.split(',').includes(HAMMER) ? key : `${key},${HAMMER}`)
/** The deck's Pokémon without the hammer: 'dragapult,crushing-hammer' is 'dragapult'. */
export const baseArchetype = (key: string | null | undefined) =>
  key ? key.split(',').filter((p) => p !== HAMMER).join(',') || null : null
export const isHammer = (key: string | null | undefined) => !!key && key.split(',').includes(HAMMER)
