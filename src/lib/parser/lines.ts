/**
 * The shapes of line TCG Live writes into a game log, so a log with lines the parser has never seen (a new
 * TCG Live version, a new card effect, a paste from somewhere else) can be noticed instead of quietly giving
 * wrong stats. Built from 1,075 real logs: every line in them matches one of these.
 *
 * `P` stands for a player name, `X` for any text (a card, an attack, a count). Lines are matched after
 * trimming, with the optional "- " sub-line marker taken off.
 */
const P = '\\S+'
const X = '.+?'
const shapes: string[] = [
  // setup
  'Setup',
  `${P} chose (?:heads|tails) for the opening coin flip\\.`,
  `${P} won the coin toss\\.`,
  `${P} decided to go (?:first|second)\\.`,
  `${P} drew \\d+ cards? for the opening hand\\.`,
  `\\d+ drawn cards?\\.`,
  `${P} took (?:a|\\d+) mulligans?\\.`,
  `Cards revealed from Mulligan \\d+`,
  `${P} drew \\d+ more cards? because ${P} took at least \\d+ mulligans?\\.`,
  // turns
  `(?:Turn # \\d+ - )?${P}'s Turn`,
  `${P} ended their turn\\.`,
  `Pokémon Checkup`,
  `Entering Sudden Death\\.`,
  `${P} lost connection and reconnected to the server\\.`,
  // cards moving
  `${P} drew ${X}\\.`,
  `${P} drew ${X} and played (?:it|them) to the ${X}\\.?`,
  `${P} played ${X}\\.`,
  `${P} played ${X} to the ${X}\\.?`,
  `${P} attached ${X} to ${X}\\.`,
  `${P} evolved ${X} to ${X}\\.`,
  `${P} devolved ${X}\\.?`,
  `${P} retreated ${X} to the ${X}\\.`,
  `${P} discarded ${X}\\.?`,
  `${P} shuffled ${X}\\.?`,
  `${P} put ${X}\\.?`,
  `${P} moved ${X}\\.?`,
  `${P} returned ${X}\\.?`,
  `${P} looked at ${X}\\.?`,
  `${P} revealed ${X}\\.?`,
  `${P} switched ${X}\\.?`,
  `${P} chose ${X}`,
  `${P} took (?:a|\\d+) Prize cards?\\.`,
  `${P} flipped (?:a coin|\\d+ coins?)${X}\\.?`,
  `${P} healed ${X}\\.?`,
  `${P} removed ${X}\\.?`,
  `${P} placed ${X}\\.?`,
  `${P} used ${X}\\.?`,
  `${P} copied ${X}\\.?`,
  `${P} benched ${X}\\.?`,
  `${P} kept ${X}\\.?`,
  `${P} has no ${X}\\.?`,
  `${P} can't ${X}\\.?`,
  `${P} didn't ${X}\\.?`,
  `${P} is ${X}\\.?`,
  `(?:A card|\\d+ cards|${X}) (?:was|were) added to ${P}['’]s hand\\.`,
  `${X} (?:was|were) (?:discarded|shuffled|put|moved|returned|placed|attached|removed) ${X}\\.?`,
  `${X} was activated\\.`,
  `${X} (?:is|are) now ${X}\\.?`,
  `${X} was switched with ${X}\\.?`,
  `${X} was Knocked Out!`,
  `${X}'s Tera effect was used\\.`,
  `${X} cannot be affected by ${X}\\.`,
  `${X} was not moved\\.`,
  `${X} (?:took|was dealt) \\d+ damage\\.?`,
  `${X} used ${X}\\.?`,
  `${X} (?:recovered|was healed|is no longer) ${X}\\.?`,
  `\\d+ damage counters? (?:was|were) placed on ${X}\\.?`,
  `(?:Damage|Effects?) (?:to|of) ${X} (?:was prevented|did not affect ${X})\\.?`,
  `Damage breakdown:`,
  `${X} damage${X}`,                 // breakdown rows ("Base damage: 120", "Weakness: +120 damage")
  `•.*`,                              // card lists
  // the end
  `${X} wins\\.?`,
  `${X} conceded\\.${X}`,
]
const RE = new RegExp(`^(?:${shapes.join('|')})$`)

/** The lines in a (normalized) log that match none of the known shapes, in order, without repeats. */
export function unknownLines(text: string): string[] {
  const out = new Set<string>()
  for (const raw of text.split('\n')) {
    const ln = raw.trim().replace(/^- /, '')
    if (ln && !RE.test(ln)) out.add(ln)
  }
  return [...out]
}
