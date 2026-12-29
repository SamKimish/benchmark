/**
 * "That's wrong" on the parser's guesses. When a user takes an auto tag off a game or changes the deck the
 * parser guessed for their opponent, a parser_feedback row records it, with how sure the parser said it was.
 * The rows keep a removed tag off when the game is analysed again, and say where the parser goes wrong.
 */
import type { Confidence, GameStats } from './parser'
import { isAutoTag } from './tags'

export type FeedbackKind = 'loss_tag' | 'win_tag' | 'opp_deck'
export interface Feedback { game_id: string; kind: FeedbackKind; guess: string | null; confidence: Confidence | null; correction: string | null; parser_version: number }

interface Filed { tags: string[]; win_tags: string[]; opp_archetype: string | null }
/** How sure the parser is, in words. */
export const SURE: Record<Confidence, string> = { high: 'Sure', medium: 'Fairly sure', low: 'A guess' }

type Sure = Pick<GameStats, 'opp_archetype'> & { confidence?: GameStats['confidence']; opp_learned?: boolean }

/**
 * What an edit says about the parser: each auto tag it took off, and the opponent's deck when it replaced
 * the parser's own guess (not a deck the user had already chosen).
 */
export function feedbackFor(gameId: string, before: Filed, after: Filed, stats: Sure, parserVersion: number): Feedback[] {
  const out: Feedback[] = []
  const row = (kind: FeedbackKind, guess: string | null, confidence: Confidence | null | undefined, correction: string | null = null) =>
    out.push({ game_id: gameId, kind, guess, confidence: confidence ?? null, correction, parser_version: parserVersion })
  for (const t of before.tags) if (isAutoTag('loss', t) && !after.tags.includes(t)) row('loss_tag', t, stats.confidence?.tags[t])
  for (const t of before.win_tags) if (isAutoTag('win', t) && !after.win_tags.includes(t)) row('win_tag', t, stats.confidence?.win_tags[t])
  // the parser's own guess, or a deck it took from this player's earlier corrections
  const guessed = before.opp_archetype === stats.opp_archetype || !!stats.opp_learned
  if (guessed && after.opp_archetype !== before.opp_archetype) row('opp_deck', stats.opp_archetype, stats.confidence?.opp_archetype, after.opp_archetype)
  return out
}

/** Auto tags the user said were wrong for a game, so analysing it again doesn't put them back. */
export function rejected(rows: Pick<Feedback, 'kind' | 'guess'>[]): { loss: Set<string>; win: Set<string> } {
  const pick = (k: FeedbackKind) => new Set(rows.filter((r) => r.kind === k && r.guess).map((r) => r.guess!))
  return { loss: pick('loss_tag'), win: pick('win_tag') }
}

/** How many times a player must make the same correction before their later games take it on their own. */
export const LEARN_AFTER = 2

/**
 * Opponent decks a player has taught the parser: a guess they changed to the same deck at least LEARN_AFTER
 * times, and to that deck in at least two thirds of their changes to that guess (so a guess they correct
 * to different decks, as different decks share a Pokémon, is left alone). Only ever used on that player's
 * own games.
 */
export function learnedDecks(rows: Pick<Feedback, 'kind' | 'guess' | 'correction'>[]): Map<string, string> {
  const byGuess = new Map<string, Map<string, number>>()
  for (const r of rows) {
    // a change back to the guess itself counts against what was learned
    if (r.kind !== 'opp_deck' || !r.guess || !r.correction) continue
    const c = byGuess.get(r.guess) ?? new Map<string, number>()
    c.set(r.correction, (c.get(r.correction) ?? 0) + 1)
    byGuess.set(r.guess, c)
  }
  const out = new Map<string, string>()
  for (const [guess, c] of byGuess) {
    const total = [...c.values()].reduce((a, b) => a + b, 0)
    const top = [...c].filter(([deck]) => deck !== guess).sort((a, b) => b[1] - a[1])[0]
    if (!top) continue
    const [best, n] = top
    if (n >= LEARN_AFTER && n * 3 >= total * 2) out.set(guess, best)
  }
  return out
}
