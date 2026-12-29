/**
 * The cards of your own deck that a game log shows: Pokémon you put into play, Trainers you played,
 * Energy and Tools you attached, your opening hand, and cards listed under your own actions (searched,
 * discarded, revealed). Used to start a deck from one game, so a new user needn't build it by hand.
 */
import { parse } from './parse'
import { enteredPlay, evolutions } from './stats'
import { normalize } from './text'
import { timeline } from './timeline'

const BASIC_ENERGY = /^Basic (\{\w\}|\w+) Energy$/

/**
 * Each card seen, with the fewest copies the log proves you had: the most of it in any one list
 * (opening hand, a search), or the number of times it was played, whichever is more. At most 4 copies
 * of anything but Basic Energy. Ordered as first seen.
 */
export function seenCards(raw: string): Map<string, number> {
  const g = parse(raw)
  const text = normalize(raw)
  const tl = timeline(raw)
  const most = new Map<string, number>()
  const bump = (name: string, n: number) => { if (name && n > (most.get(name) ?? 0)) most.set(name, n) }
  const countIn = (names: string[]) => {
    const c = new Map<string, number>()
    for (const n of names) c.set(n, (c.get(n) ?? 0) + 1)
    return c
  }

  // the opening hand, and any list of cards under one of your own actions
  for (const [n, k] of countIn(g.openingHand)) bump(n, k)
  const mine = [...tl.setup, ...tl.turns.flatMap((t) => t.events)].filter((e) => e.who === 'me')
  for (const e of mine) for (const [n, k] of countIn(e.cards)) bump(n, k)

  // every copy played: Pokémon put into play or evolved into, Trainers played, Energy and Tools attached
  const plays: string[] = [
    ...enteredPlay(text, g.me).map(([, n]) => n),
    ...evolutions(text, g.me).map(([, n]) => n),
    ...mine.filter((e) => (e.kind === 'trainer' || e.kind === 'stadium' || e.kind === 'attach') && e.card).map((e) => e.card!),
  ]
  for (const [n, k] of countIn(plays)) bump(n, k)

  for (const [n, k] of most) if (!BASIC_ENERGY.test(n)) most.set(n, Math.min(k, 4))
  return most
}

/** The Pokémon you put into play or evolved into: known to be Pokémon even when the card data lacks them. */
export function seenPokemon(raw: string): Set<string> {
  const g = parse(raw)
  const text = normalize(raw)
  return new Set([...enteredPlay(text, g.me), ...evolutions(text, g.me)].map(([, n]) => n))
}
