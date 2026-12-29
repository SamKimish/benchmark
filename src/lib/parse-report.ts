/**
 * Server logs for logs the parser may have misread, so they can be found in the Vercel logs (search for
 * "parser_warning") without anyone having to notice a wrong tag first. No player names or log text go in,
 * only the warning codes, the decks, and unknown lines with the names taken out.
 */
import type { GameStats } from './parser'
import { PARSER_VERSION } from './games'

export type ParseContext = 'upload' | 'reanalyse' | 'redeck'

export function reportWarnings(context: ParseContext, s: Pick<GameStats, 'warnings' | 'my_archetype' | 'opp_archetype'>) {
  if (!s.warnings.length) return
  console.warn(JSON.stringify({
    event: 'parser_warning', context, parser_version: PARSER_VERSION,
    codes: s.warnings.map((w) => w.code), my_archetype: s.my_archetype, opp_archetype: s.opp_archetype,
    unknown_lines: s.warnings.find((w) => w.code === 'unknown_lines')?.lines,
  }))
}

/** A log the parser couldn't read at all. */
export function reportFailure(context: ParseContext, error: unknown) {
  console.warn(JSON.stringify({
    event: 'parser_warning', context, parser_version: PARSER_VERSION, codes: ['parse_failed'],
    error: error instanceof Error ? error.message : String(error),
  }))
}
