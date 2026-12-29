import { esc, normalize } from './parser/text'
import type { GameStats } from './parser'
import { gameSprites } from './archetypes'
import { tagInfos, type TagBook, type TagInfo } from './tags'
import type { Deck, Game } from './types'

/** What the opponent is called on a shared page when their name is hidden. */
export const HIDDEN_OPPONENT = 'Opponent'

/**
 * Everything a share link shows, worked out once when the link is made (and again when its settings change).
 * Nothing else about the game or the sharer is readable through the link: not the notes, not other games,
 * and not the opponent's name unless the sharer turned it on.
 */
export interface ShareSnapshot {
  v: 1
  log: string
  stats: GameStats
  result: 'W' | 'L' | null
  played_at: string
  went_first: boolean | null
  my_archetype: string | null
  my_sprites: string[]
  opp_archetype: string | null
  /** the opponent's TCG Live name, or null when hidden */
  opponent: string | null
  deck: { name: string; version: string } | null
  /** the deck's list, for card pictures in the timeline */
  decklist: string | null
  tags: TagInfo[]
  win_tags: TagInfo[]
}

/** Swap a player name for another wherever it stands as a whole word ("Ash", "Ash's", but not "Ashley"). */
export function replaceName(text: string, name: string, as: string): string {
  if (!name) return text
  return text.replace(new RegExp(`(?<![\\w])${esc(name)}(?![\\w])`, 'g'), as)
}

/**
 * The opponent's name or names in a log. Usually the parser has it from their turns; a log that stops before
 * their first turn still names them in the coin toss and the opening draws.
 */
export function opponentNames(log: string, me: string, opponent: string | null): string[] {
  const out = new Set<string>(opponent ? [opponent] : [])
  const text = normalize(log)
  for (const re of [/^(\S+)'s Turn$/gm, /^(\S+) (?:drew|decided to go|won the coin toss|chose (?:heads|tails)|played|attached|retreated|took|mulligan)/gm]) {
    for (const m of text.matchAll(re)) if (m[1] !== me) out.add(m[1])
  }
  // the parser's placeholders and the hidden name itself are never names to hide
  for (const n of ['__OPP__', HIDDEN_OPPONENT, 'A', 'The', 'Your']) out.delete(n)
  return [...out].sort((a, b) => b.length - a.length)
}

/** A copy of a game's log and stats with the opponent's name taken out. */
export function redactOpponent(log: string, stats: GameStats, names: string[]) {
  let text = log
  let json = JSON.stringify(stats)
  for (const n of names) {
    text = replaceName(text, n, HIDDEN_OPPONENT)
    // the name as it sits inside a JSON string
    json = replaceName(json, JSON.stringify(n).slice(1, -1), HIDDEN_OPPONENT)
  }
  return { log: text, stats: JSON.parse(json) as GameStats }
}

/** The snapshot a share link serves for one game. */
export function shareSnapshot(game: Game, deck: Deck | undefined, book: TagBook, showOpponent: boolean): ShareSnapshot {
  const names = showOpponent ? [] : opponentNames(game.log, game.me, game.opponent)
  const { log, stats } = showOpponent ? { log: game.log, stats: game.stats } : redactOpponent(game.log, game.stats, names)
  return {
    v: 1,
    log,
    stats,
    result: game.result,
    played_at: game.played_at,
    went_first: game.went_first,
    my_archetype: deck?.archetype ?? game.my_archetype,
    my_sprites: gameSprites(game, deck),
    opp_archetype: game.opp_archetype,
    opponent: showOpponent ? game.opponent : null,
    deck: deck ? { name: deck.name, version: deck.version } : null,
    decklist: deck?.decklist ?? null,
    tags: tagInfos('loss', game.tags, book),
    win_tags: tagInfos('win', game.win_tags, book),
  }
}

/** A new share token: 128 random bits, URL-safe. */
export function newShareToken(): string {
  const b = new Uint8Array(16)
  crypto.getRandomValues(b)
  return Buffer.from(b).toString('base64url')
}
