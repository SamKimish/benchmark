/** Rows exported from Training Court's `logs` table, and which Benchmark deck each one belongs to. */
import spec from './training-court-decks.json'
import { prettyArch } from './format'

export interface TcLog {
  id: string
  created_at: string
  log: string
  archetype: string
  opp_archetype: string | null
  result: 'W' | 'L' | null
  decklist_id: string | null
}

export interface DeckSpec {
  name: string
  version: string
  version_order: number
  archetype: string
  basics?: number
  active?: boolean
  decklist?: string
  match: [string, string | null][]
}

export const TC_DECKS = spec.decks as DeckSpec[]

/** Sam's hand-made deck spec a Training Court row was played with, by its archetype and decklist id. */
export const tcDeckSpec = (l: Pick<TcLog, 'archetype' | 'decklist_id'>) =>
  TC_DECKS.find((d) => d.match.some(([a, id]) => a === l.archetype && id === (l.decklist_id ?? null)))

/** A deck an import needs: what goes in the decks table. */
export type NewDeck = Omit<DeckSpec, 'match'>

/**
 * The decks a Training Court export's games are filed under, worked out from the export itself.
 *
 * Training Court labels each game with an archetype ('gardevoir,jellicent') and, once you saved a
 * list there, a decklist id. Every archetype that names the same deck (by its Limitless name) is one
 * deck, and each decklist id in it is a version, numbered in the order you first played it. Games
 * from before you saved a list go with the list when the deck only ever had one, else they are a
 * version of their own. The newest version is active, older ones are not.
 *
 * Sam's own export keeps the deck names he built by hand (training-court-decks.json): an export with
 * any game played with one of his decklists is his.
 */
export function tcDeckPlan(rows: TcLog[]): { decks: NewDeck[]; deckOf: (row: TcLog) => NewDeck | undefined } {
  const isSams = rows.some((r) => r.decklist_id && tcDeckSpec(r))
  const byRow = new Map<TcLog, NewDeck>()
  const decks = new Map<string, NewDeck>()
  const keep = (d: NewDeck) => { const k = `${d.name}|${d.version}`; if (!decks.has(k)) decks.set(k, d); return decks.get(k)! }
  const rest: TcLog[] = []
  for (const r of rows) {
    const s = isSams ? tcDeckSpec(r) : undefined
    if (s) { const { match: _, ...d } = s; byRow.set(r, keep(d)) } else rest.push(r)
  }
  // deck name -> decklist id ('' = no list) -> its games
  const lines = new Map<string, Map<string, TcLog[]>>()
  for (const r of rest) {
    if (!r.archetype) continue
    const name = prettyArch(r.archetype)
    if (!lines.has(name)) lines.set(name, new Map())
    const lists = lines.get(name)!
    const id = r.decklist_id ?? ''
    if (!lists.has(id)) lists.set(id, [])
    lists.get(id)!.push(r)
  }
  const first = (games: TcLog[]) => games.reduce((m, g) => (g.created_at < m ? g.created_at : m), games[0].created_at)
  for (const [name, lists] of lines) {
    const listed = [...lists.keys()].filter((id) => id)
    if (listed.length === 1 && lists.has('')) {   // games from before the list was saved are the same deck
      lists.get(listed[0])!.push(...lists.get('')!)
      lists.delete('')
    }
    const versions = [...lists.values()].sort((a, b) => first(a).localeCompare(first(b)))
    versions.forEach((games, i) => {
      // the archetype most of the version's games carry
      const count = new Map<string, number>()
      for (const g of games) count.set(g.archetype, (count.get(g.archetype) ?? 0) + 1)
      const archetype = [...count].sort((a, b) => b[1] - a[1])[0][0]
      const deck = keep({ name, version: `v${i + 1}`, version_order: i + 1, archetype, active: i === versions.length - 1 })
      for (const g of games) byRow.set(g, deck)
    })
  }
  return { decks: [...decks.values()], deckOf: (r) => byRow.get(r) }
}

export function isTcExport(x: unknown): x is TcLog[] {
  return Array.isArray(x) && x.every((r) => r && typeof r.log === 'string' && typeof r.created_at === 'string')
}
