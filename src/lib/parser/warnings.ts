/**
 * Signs that the parser may have read a log wrongly. They are saved with the game's stats and logged on the
 * server, so a new TCG Live log format or a deck the parser can't name shows up instead of quietly giving
 * wrong tags.
 */
import { esc } from './text'
import { unknownLines } from './lines'

export type WarningCode = 'no_result' | 'no_opponent' | 'no_my_archetype' | 'no_opp_archetype' | 'unknown_lines'

export interface ParseWarning {
  code: WarningCode
  /** for unknown_lines: up to five of them, with both player names replaced by "P" */
  lines?: string[]
}

export const WARNING_TEXT: Record<WarningCode, string> = {
  no_result: "The log stops before anyone wins, so there's no result.",
  no_opponent: "Couldn't find the opponent's turns.",
  no_my_archetype: "Couldn't tell which deck you played.",
  no_opp_archetype: "Couldn't tell which deck your opponent played.",
  unknown_lines: "Some lines in the log weren't recognised, so the stats may be off.",
}

export function logWarnings(
  text: string,
  s: { me: string; opponent: string | null; result: 'W' | 'L' | null; my_archetype: string | null; opp_archetype: string | null },
): ParseWarning[] {
  const out: ParseWarning[] = []
  if (s.result === null) out.push({ code: 'no_result' })
  if (!s.opponent) out.push({ code: 'no_opponent' })
  if (!s.my_archetype) out.push({ code: 'no_my_archetype' })
  if (s.opponent && !s.opp_archetype) out.push({ code: 'no_opp_archetype' })
  const unknown = unknownLines(text)
  if (unknown.length) {
    const names = new RegExp([s.me, s.opponent].filter((n): n is string => !!n).map(esc).join('|') || '(?!)', 'g')
    out.push({ code: 'unknown_lines', lines: unknown.slice(0, 5).map((l) => l.replace(names, 'P').slice(0, 160)) })
  }
  return out
}
