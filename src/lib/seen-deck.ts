/** A first decklist for a deck made from one game: the cards its log showed, sorted into sections. */
import { cardInfo } from './cardinfo'
import { prettyArch } from './format'
import { seenCards, seenPokemon } from './parser/seen-cards'
import type { DeckDraft } from '@/app/decks/DeckEditor'

const SECTIONS = [['P', 'Pokémon'], ['T', 'Trainer'], ['E', 'Energy']] as const

/**
 * The cards as a TCG Live style list, without set codes (the editor picks the printings). A card the
 * card data doesn't know is a Pokémon if it was put into play, Energy if it's named so, else a Trainer.
 */
export function seenDecklist(log: string): string {
  const seen = seenCards(log)
  const info = cardInfo(seen.keys())
  const mons = seenPokemon(log)
  const kind = (n: string) => info[n]?.t ?? (mons.has(n) ? 'P' : / Energy$/.test(n) ? 'E' : 'T')
  return SECTIONS.map(([t, label]) => {
    const rows = [...seen].filter(([n]) => kind(n) === t)
    if (!rows.length) return ''
    return `${label}: ${rows.reduce((s, [, k]) => s + k, 0)}\n` + rows.map(([n, k]) => `${k} ${n}`).join('\n')
  }).filter(Boolean).join('\n\n')
}

export function deckFromGame(g: { id: string; log: string; my_archetype: string | null; opponent: string | null }): DeckDraft | undefined {
  try {
    return { decklist: seenDecklist(g.log), name: g.my_archetype ? prettyArch(g.my_archetype) : '', archetype: g.my_archetype, gameId: g.id, opponent: g.opponent }
  } catch {
    return undefined   // a log the parser can't read: start from an empty deck
  }
}
