/** One flat row of stats and loss tags per game. Port of the ptcg-pipeline build.py. */
import { ABILITIES, parse, ParsedGame, TWO_PRIZERS_SUPPORT } from './parse'
import { cardSlug, esc, normalize, splitCards } from './text'
import { isBasicMon, planFor, type Plan } from './plan'
import { baseArchetype, guessArchetype, withHammer, type Confidence } from './archetype'
import RETREAT_LOCK_LIST from './retreat-locks.json'
import { abilityLocks, type AbilityLock } from './ability-lock'
import { logWarnings, type ParseWarning } from './warnings'

const SUPPORT_EX = new Set([...TWO_PRIZERS_SUPPORT, 'Latias ex', 'Bloodmoon Ursaluna ex', 'Iron Thorns ex', 'Shaymin'])
SUPPORT_EX.delete('Squawkabilly ex')
const NON_DAMAGE = new Set(['Recon Directive', 'Flip the Script', 'Fighting Gong', 'Tuck Tail', 'Run Errand', 'Bubble Gathering'])
const BASIC_ENERGY = /^Basic \w+ Energy$/
const HAND_DISRUPTION = new Set(['Unfair Stamp', 'Judge', 'Iono', 'Roxanne', "Xerosic's Machinations", 'Eri', 'Marnie', 'Red Card', 'Special Red Card'])
// "Pokémon|Attack" pairs that stop the Defending Pokémon retreating, built from the card data by scripts/build-cards.mjs
const RETREAT_LOCKS = new Set<string>(RETREAT_LOCK_LIST)

/**
 * Times `by` retreat-locked the other player's Active and it hurt: on the locked player's next turn the
 * Pokémon was still stuck in the Active Spot (not switched out or evolved, which clears the lock) and it
 * either couldn't attack or was Knocked Out on the turn after.
 */
export function retreatLocks(g: ParsedGame, by: 'me' | 'opp') {
  const lockBy = by === 'me' ? g.me : g.opp
  const victim = by === 'me' ? g.opp : g.me
  if (!lockBy || !victim) return 0
  const reLock = new RegExp(`^${esc(lockBy)}'s (.+?) used (.+?) on ${esc(victim)}['’]s (.+?)(?: for \\d+ damage)?\\.`)
  const reNewActive = new RegExp(`^${esc(victim)}['’]s .+? is now in the Active Spot`)
  const side = by === 'me' ? 'opp' : 'me'
  let n = 0
  g.turns.forEach((t, ti) => {
    if (t.who !== by) return
    for (const ln of t.lines) {
      const m = ln.match(reLock)
      if (!m || !RETREAT_LOCKS.has(`${m[1]}|${m[2]}`)) continue
      const mon = m[3]
      if (g.kos.some((k) => k.turnIdx === ti && k.side === side && k.mon === mon)) continue
      const next = g.turns[ti + 1]
      if (!next || next.who !== side) continue
      const escaped = next.lines.some((l) => reNewActive.test(l) || (l.startsWith(`${victim} evolved ${mon} to `) && l.includes('Active Spot')))
      if (escaped) continue
      const kodAfter = g.kos.some((k) => k.turnIdx === ti + 2 && k.side === side && k.mon === mon)
      if (!next.attacked || kodAfter) n++
    }
  })
  return n
}

/**
 * How far to trust each tag. Tags read straight off the log (a mulligan, a deck out, two Itchy Pollens) are
 * high. Tags that depend on knowing the deck's game plan are high when the plan was written for the deck or
 * learned from its games, medium when it is guessed from the archetype's name, and low when no main attacker could be worked out.
 * Tags that say an event happened but not that it cost the game ('Hand disrupted' for any Iono) are medium,
 * and the catch-all 'Outpaced' is low: it only means nothing else was found.
 */
const PLAN_TAGS = new Set(['Slow start', "Line KO'd early", 'Missed attacks', 'Fast setup'])
const MEDIUM_TAGS = new Set(['Hand disrupted', 'Disrupted their hand', 'Retreat locked', 'Gave up first KO on ex', 'Took first KO on ex', 'Budew open'])
const LOW_TAGS = new Set(['Outpaced', 'Outpaced them'])
export function tagConfidence(tag: string, plan: Pick<Plan, 'source' | 'attackers'>): Confidence {
  if (LOW_TAGS.has(tag)) return 'low'
  if (PLAN_TAGS.has(tag)) return !plan.attackers.size ? 'low' : plan.source === 'name' ? 'medium' : 'high'
  if (MEDIUM_TAGS.has(tag)) return 'medium'
  return 'high'
}

/** (my turn number, Pokémon) for each Pokémon `who` put into play; turn 0 = setup. */
export function enteredPlay(text: string, who: string): [number, string][] {
  const out: [number, string][] = []
  const q = esc(who)
  const re = new RegExp(`^-? ?${q} (?:played|drew) (.+?) (?:to|and played it to) the (?:Bench|Active Spot)`)
  const reMany = new RegExp(`^- ${q} drew \\d+ cards and played them to the Bench`)
  const lines = text.split('\n')
  let turn = 0
  lines.forEach((ln, i) => {
    const h = ln.match(/^(\S+)'s Turn$/)
    if (h) { if (h[1] === who) turn++; return }
    const m = ln.match(re)
    if (m && !m[1].includes('cards')) { out.push([turn, m[1]]); return }
    if (reMany.test(ln) && i + 1 < lines.length)
      for (const c of lines[i + 1].trim().replace(/^•+/, '').split(',')) out.push([turn, c.trim()])
  })
  return out
}

/**
 * My turn the main attacker came online: the turn it evolved, or, for a Basic attacker (Mega Rayquaza
 * ex, Raging Bolt ex), the turn it first attacked. null if it never did.
 */
export function onlineTurn(text: string, who: string, plan: Plan): number | null {
  const evolved = evolutions(text, who).find(([, p]) => plan.attackers.has(cardSlug(p)))?.[0] ?? null
  const basics = [...plan.attackers].filter(isBasicMon)
  if (!basics.length) return evolved
  const re = new RegExp(`^${esc(who)}'s (.+?) used (.+?)(?: on |\\.|$)`)
  let turn = 0, attacked: number | null = null
  for (const ln of text.split('\n')) {
    const h = ln.match(/^(\S+)'s Turn$/)
    if (h) { if (h[1] === who) turn++; continue }
    const m = ln.match(re)
    // an attack names its target ("used Storm Emerald on ..."); Abilities like Ruler's Roar don't
    if (m && ln.includes(' on ') && !NON_DAMAGE.has(m[2]) && !ABILITIES.has(m[2]) && basics.includes(cardSlug(m[1]))) { attacked = turn; break }
  }
  return evolved === null ? attacked : attacked === null ? evolved : Math.min(evolved, attacked)
}

/** Every Pokémon name `who` evolved into, with the turn it happened. */
export function evolutions(text: string, who: string): [number, string][] {
  const out: [number, string][] = []
  const re = new RegExp(`^${esc(who)} evolved .+? to (.+?) (?:in the Active Spot|on the Bench)`)
  let turn = 0
  for (const ln of text.split('\n')) {
    const h = ln.match(/^(\S+)'s Turn$/)
    if (h) { if (h[1] === who) turn++; continue }
    const m = ln.match(re)
    if (m) out.push([turn, m[1]])
  }
  return out
}

/** Prize states, who took my prizes, the first prize trade, and the cards the opponent played. */
function extras(text: string, me: string, opp: string | null) {
  const q = esc(opp ?? '__OPP__'), qMe = esc(me)
  const reUsed = new RegExp(`^${qMe}'s (.+?) used (.+?)(?: on |\\.|$)`)
  const reOppPlayed = new RegExp(`^${q} played (.+?)(?: to the (?:Bench|Active Spot|Stadium spot))?\\.$`)
  const reOppAttached = new RegExp(`^${q} attached (.+?) to `)
  let meP = 0, oppP = 0
  const states: [number, number][] = [[0, 0]]
  let attacker: string | null = null
  const prizeBy: Record<string, number> = {}
  let closer: string | null = null
  let firstGiven: number | null = null, firstTaken: number | null = null
  const oppCards = new Set<string>()
  for (const ln of text.split('\n')) {
    if (/^\S+'s Turn$/.test(ln)) { attacker = null; continue }
    let m = ln.match(reUsed)
    if (m && !NON_DAMAGE.has(m[2])) attacker = m[1]
    if ((m = ln.match(reOppPlayed)) && !BASIC_ENERGY.test(m[1])) oppCards.add(m[1])
    if ((m = ln.match(reOppAttached)) && !BASIC_ENERGY.test(m[1])) oppCards.add(m[1])
    if ((m = ln.match(/^(\S+) took (a|\d+) Prize cards?\./))) {
      const k = m[2] === 'a' ? 1 : Number(m[2])
      if (m[1] === me) {
        meP += k
        const who = attacker ?? 'Ability or effect'
        prizeBy[who] = (prizeBy[who] ?? 0) + k
        closer = who
        firstTaken ??= k
      } else {
        oppP += k
        firstGiven ??= k
      }
      states.push([meP, oppP])
    }
  }
  return {
    states, prizeBy, closer, firstGiven, firstTaken, oppCards: [...oppCards].sort(),
    maxDeficit: Math.max(...states.map(([a, b]) => b - a)),
  }
}

/** Short labels for what went wrong (or was rough) in a game. A game can carry several. */
function tags(g: ParsedGame, text: string, x: ReturnType<typeof extras>, slow: boolean, supportKod: string[], earlyLineKo: number, idle: number, lost: boolean, abilityLocked: AbilityLock) {
  const opp = esc(g.opp ?? '__OPP__')
  const out: string[] = []
  if (g.myMulligans) out.push('Mulligan')
  if (slow && g.myTurns >= 3) out.push('Slow start')
  if (earlyLineKo) out.push("Line KO'd early")
  if (supportKod.length) out.push("Support ex KO'd")
  if (x.firstGiven && x.firstGiven >= 2 && g.firstPrize === 'opp') out.push('Gave up first KO on ex')
  if ((text.match(new RegExp(`^${opp}'s Budew used Itchy Pollen`, 'gm')) ?? []).length >= 2) out.push('Item locked')
  if (retreatLocks(g, 'opp')) out.push('Retreat locked')
  if (abilityLocked.turns >= 2) out.push('Ability locked')
  const denied = g.opp ? energyDenied(text, g.opp, g.me) : 0
  if (denied) out.push('Energy denied')
  if ([...text.matchAll(new RegExp(`^${opp} played (.+?)\\.$`, 'gm'))].some((m) => HAND_DISRUPTION.has(m[1]))) out.push('Hand disrupted')
  if (idle >= 2) out.push('Missed attacks')
  if (g.endReason === 'deckout' && lost) out.push('Decked out')
  if (g.endReason === 'i_conceded' && g.myTurns < 3) out.push('Early concede')
  if (!out.length && lost) out.push('Outpaced')
  return out
}

/** Energy the `by` player's trainers knocked off the other player's Pokémon. */
function energyDenied(text: string, by: string, from: string) {
  const rePlayed = new RegExp(`^${esc(by)} played (.+?)\\.$`)
  const reDiscard = new RegExp(`^- .*Energy was discarded from ${esc(from)}'s`)
  let last: string | null = null, n = 0
  for (const ln of text.split('\n')) {
    const m = ln.match(rePlayed)
    if (m) last = m[1]
    else if (!ln.startsWith('-')) last = null
    if (last && reDiscard.test(ln)) n++
  }
  return n
}

/** The other side of the loss tags: short labels for what went right in a game. */
function winTags(g: ParsedGame, text: string, x: ReturnType<typeof extras>, online: number | null, heads: number, won: boolean, lockedThem: AbilityLock) {
  const me = esc(g.me)
  const out: string[] = []
  if (online !== null && online <= 2) out.push('Fast setup')
  if (g.openingActive === 'Budew') out.push('Budew open')
  if (g.oppMulligans) out.push('Opp mulligan')
  if (x.firstTaken && x.firstTaken >= 2 && g.firstPrize === 'me') out.push('Took first KO on ex')
  if (g.kos.some((k) => k.side === 'opp' && SUPPORT_EX.has(k.mon))) out.push("KO'd their support ex")
  if ((text.match(new RegExp(`^${me}'s Budew used Itchy Pollen`, 'gm')) ?? []).length >= 2) out.push('Item locked them')
  if (lockedThem.turns >= 2) out.push('Ability locked them')
  if (heads >= 2) out.push('Hammers hit')
  else if (g.opp && energyDenied(text, g.me, g.opp)) out.push('Energy denied them')
  if ([...text.matchAll(new RegExp(`^${me} played (.+?)\\.$`, 'gm'))].some((m) => HAND_DISRUPTION.has(m[1]))) out.push('Disrupted their hand')
  if (g.endReason === 'deckout' && won) out.push('Opp decked out')
  if (g.endReason === 'opp_conceded' && g.oppTurns < 3) out.push('Opp early concede')
  if (!out.length && won) out.push('Outpaced them')
  return out
}

export const END_REASONS: Record<string, string> = {
  opp_conceded: 'Opponent conceded', i_conceded: 'I conceded', prizes: 'Prizes',
  no_bench: 'No benched Pokémon', timeout: 'Opponent timed out', deckout: 'Deck out', other: 'Other',
}

export interface GameStats {
  me: string
  opponent: string | null
  /** null when the log was cut off before the game ended */
  result: 'W' | 'L' | null
  went_first: boolean | null
  won_flip: boolean
  my_archetype: string | null
  opp_archetype: string | null
  opening_active: string | null
  opening_hand: string[]
  mulligans: number
  opp_mulligans: number
  line_basics_by_t1: number
  line_basics_by_t2: number
  first_attacker_turn: number | null
  my_turns: number
  opp_turns: number
  prizes_taken: number
  prizes_given: number
  first_prize: 'Me' | 'Opponent' | 'None'
  support_ex_benched: string[]
  support_ex_kod: string[]
  early_line_kos: number
  dive_placements: number
  dive_converted: number
  idle_turns_after_online: number
  end_reason: string
  tags: string[]
  win_tags: string[]
  max_deficit: number
  first_given_prizes: number | null
  first_taken_prizes: number | null
  prize_states: [number, number][]
  prize_takers: Record<string, number>
  closer: string | null
  opp_cards: string[]
  opp_pokemon: string[]
  hammers_played: number
  hammer_heads: number
  /** my turns where the opponent's lock switched off Abilities my Pokémon in play have, and the cards that did it */
  ability_locked_turns: number
  ability_locked_by: string[]
  /** how sure the parser is of each guess: see guessArchetype and tagConfidence */
  confidence: {
    my_archetype: Confidence
    opp_archetype: Confidence
    tags: Record<string, Confidence>
    win_tags: Record<string, Confidence>
  }
  /** signs the log may have been misread: no result, no deck, lines the parser doesn't know */
  warnings: ParseWarning[]
  /** set by the app, not the parser: the opponent's deck was renamed from what the player taught it (learnedDecks) */
  opp_learned?: boolean
}

/**
 * Did `who` show `card` anywhere in the log: played it, drew it, put it in hand, or had it in a
 * revealed list of cards (opening hand, a draw, a discard...)? A "• a, b, c" list belongs to the
 * player named on the line above it ("- Sam drew 8 cards.", "- Opp moved Sam's 2 cards to the
 * discard pile."), or, for "- 7 drawn cards." and mulligan reveals, the line above that.
 */
export function showedCard(text: string, who: string, names: string[], card: string): boolean {
  const lines = text.split('\n').map((l) => l.trim().replace(/^- /, ''))
  const owner = (ln: string) =>
    names.find((n) => ln.includes(`${n}'s `) || ln.includes(`${n}\u2019s `)) ?? names.find((n) => ln.startsWith(`${n} `)) ?? null
  return lines.some((ln, i) => {
    if (ln === `${who} played ${card}.` || ln === `${who} drew ${card}.` || ln === `${card} was added to ${who}'s hand.`) return true
    if (!ln.startsWith('•') || !splitCards(ln.slice(1).trim()).includes(card)) return false
    let j = i - 1
    while (j > 0 && (/^\d+ drawn cards/.test(lines[j]) || lines[j].startsWith('Cards revealed from Mulligan'))) j--
    return j >= 0 && owner(lines[j]) === who
  })
}

/**
 * Parse a raw log into stats. `archetype` is my deck's archetype slug when known (e.g. from the
 * deck it was uploaded against); otherwise it is detected from the Pokémon I played.
 */
export function gameStats(raw: string, opts: { me?: string; archetype?: string | null; attackers?: string[] } = {}): GameStats {
  const g = parse(raw, opts.me)
  const text = normalize(raw)
  const ins = enteredPlay(text, g.me)
  const myMons = [...ins.map(([, p]) => p), ...evolutions(text, g.me).map(([, p]) => p)]
  const oppMons = g.opp ? [...enteredPlay(text, g.opp), ...evolutions(text, g.opp)].map(([, p]) => p) : []
  // a side that showed a Crushing Hammer (played, drawn, in the opening hand...) is the hammer version of its deck ('Dragapult + Hammers')
  const hammered = (who: string | null, key: string | null) =>
    key && who && showedCard(text, who, [g.me, g.opp].filter((n): n is string => !!n), 'Crushing Hammer') ? withHammer(key) : key
  // attacks each Pokémon made, so a deck is named after what it attacked with, not a Bench engine
  const attacks = (who: string | null) => {
    const out: Record<string, number> = {}
    if (!who) return out
    const re = new RegExp(`^${esc(who)}'s (.+?) used (.+?) on `)
    for (const ln of text.split('\n')) {
      const m = ln.match(re)
      if (m && !NON_DAMAGE.has(m[2]) && !ABILITIES.has(m[2])) out[m[1]] = (out[m[1]] ?? 0) + 1
    }
    return out
  }
  const myGuess = guessArchetype(myMons, attacks(g.me)), oppGuess = guessArchetype(oppMons, attacks(g.opp))
  const myArch = opts.archetype ?? hammered(g.me, myGuess.slug)
  const oppArch = hammered(g.opp, oppGuess.slug)
  const plan = planFor(baseArchetype(myArch), opts.attackers, myMons)
  const inPlan = (set: Set<string>, mon: string) => set.has(cardSlug(mon))

  const lineT1 = ins.filter(([t, p]) => inPlan(plan.lineBasics, p) && t <= 1).length
  const lineT2 = ins.filter(([t, p]) => inPlan(plan.lineBasics, p) && t <= 2).length
  const supportBenched = [...new Set(ins.map(([, p]) => p).filter((p) => SUPPORT_EX.has(p)))].sort()
  const supportKod = g.kos.filter((k) => k.side === 'me' && SUPPORT_EX.has(k.mon)).map((k) => k.mon)

  // Phantom Dive spread: did each placement's target get Knocked Out by me later in the game?
  const myKos = g.kos.filter((k) => k.side === 'opp')
  const conv = g.diveSpread.filter((s) => myKos.some((k) => k.mon === s.target && k.turn >= s.turn)).length
  // Turns after the main attacker came online where I did not attack (skip the turn it evolved)
  const online = onlineTurn(text, g.me, plan)
  const idle = online ? g.turns.filter((t) => t.who === 'me' && t.n > online && !t.attacked).length : 0

  const win = g.winnerIsMe === true
  const slow = online === null || online > 3
  const earlyLineKo = g.kos.filter((k) => k.side === 'me' && inPlan(plan.lineEarly, k.mon) && k.turn <= 3).length
  const x = extras(text, g.me, g.opp)
  const locked = abilityLocks(text, g.me, g.opp, 'opp')
  const lockedThem = abilityLocks(text, g.me, g.opp, 'me')
  let hammers = 0, heads = 0
  const tl = text.split('\n')
  tl.forEach((ln, i) => {
    if (ln !== `${g.me} played Crushing Hammer.`) return
    hammers++
    if (tl[i + 1] === `- ${g.me} flipped a coin and it landed on heads.`) heads++
  })
  const lossTags = tags(g, text, x, slow, supportKod, earlyLineKo, idle, g.winnerIsMe === false, locked)
  const goodTags = winTags(g, text, x, online, heads, win, lockedThem)
  const sure = (list: string[]) => Object.fromEntries(list.map((t) => [t, tagConfidence(t, plan)]))
  const s: Omit<GameStats, 'warnings'> = {
    me: g.me,
    opponent: g.opp,
    result: g.winnerIsMe === null ? null : win ? 'W' : 'L',
    went_first: g.wentFirst,
    won_flip: g.wonFlip,
    my_archetype: myArch,
    opp_archetype: oppArch,
    opening_active: g.openingActive,
    opening_hand: g.openingHand,
    mulligans: g.myMulligans,
    opp_mulligans: g.oppMulligans,
    line_basics_by_t1: lineT1,
    line_basics_by_t2: lineT2,
    first_attacker_turn: online,
    my_turns: g.myTurns,
    opp_turns: g.oppTurns,
    prizes_taken: g.prizesMe,
    prizes_given: g.prizesOpp,
    first_prize: g.firstPrize === 'me' ? 'Me' : g.firstPrize === 'opp' ? 'Opponent' : 'None',
    support_ex_benched: supportBenched,
    support_ex_kod: supportKod,
    early_line_kos: earlyLineKo,
    dive_placements: g.diveSpread.length,
    dive_converted: conv,
    idle_turns_after_online: idle,
    end_reason: END_REASONS[g.endReason],
    tags: lossTags,
    win_tags: goodTags,
    max_deficit: x.maxDeficit,
    first_given_prizes: x.firstGiven,
    first_taken_prizes: x.firstTaken,
    prize_states: x.states,
    prize_takers: x.prizeBy,
    closer: win && (g.endReason === 'prizes' || g.endReason === 'no_bench') ? x.closer : null,
    opp_cards: x.oppCards,
    opp_pokemon: [...new Set(oppMons)].sort(),
    hammers_played: hammers,
    hammer_heads: heads,
    ability_locked_turns: locked.turns,
    ability_locked_by: locked.by,
    confidence: {
      my_archetype: opts.archetype ? 'high' : myGuess.confidence,
      opp_archetype: oppGuess.confidence,
      tags: sure(lossTags),
      win_tags: sure(goodTags),
    },
  }
  return { ...s, warnings: logWarnings(text, s) }
}
