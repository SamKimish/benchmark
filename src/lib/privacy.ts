/** Shown in place of an opponent's username when the user has hidden opponents' names. */
export const HIDDEN_NAME = 'Opponent'

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * A log with one player's username swapped for "Opponent", wherever it stands as a whole name (so a
 * username that is also part of a card name, like "Pika", doesn't touch "Pikachu").
 */
export function maskName(log: string, name: string | null | undefined, as = HIDDEN_NAME): string {
  if (!name || name.length < 2) return log
  return log.replace(new RegExp(`(?<![\\p{L}\\p{N}_])${escape(name)}(?![\\p{L}\\p{N}_])`, 'gu'), as)
}

/** A row with its opponent's name taken out, when the user has asked for that. */
export function hideOpponent<T extends { opponent: string | null }>(row: T, hide: boolean): T {
  return hide && row.opponent ? { ...row, opponent: null } : row
}
