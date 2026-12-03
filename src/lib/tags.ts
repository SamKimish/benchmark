/** The loss reasons the log parser can tag a game with; users can add their own on top. */
export const LOSS_TAGS = [
  'Mulligan', 'Slow start', "Line KO'd early", "Support ex KO'd", 'Gave up first KO on ex', 'Item locked',
  'Retreat locked', 'Ability locked', 'Energy denied', 'Hand disrupted', 'Missed attacks', 'Decked out', 'Early concede', 'Outpaced',
]

/** And the win reasons, the other side of the same coin. */
export const WIN_TAGS = [
  'Fast setup', 'Budew open', 'Opp mulligan', 'Took first KO on ex', "KO'd their support ex", 'Item locked them', 'Ability locked them',
  'Hammers hit', 'Energy denied them', 'Disrupted their hand', 'Opp decked out', 'Opp early concede', 'Outpaced them',
]

/** Loss reasons sit in `games.tags`, win reasons in `games.win_tags`. */
export type TagKind = 'loss' | 'win'

/** A tag the user made up. Games point at it by id, so renaming it renames it everywhere. */
export interface CustomTag { id: string; kind: TagKind; name: string }

/**
 * One tag as a game holds it: `ref` is what is stored on the game (an auto tag's name, or a custom
 * tag's id), `name` what is shown, and `auto` whether the log parser hands it out.
 */
export interface TagInfo { ref: string; name: string; auto: boolean }

/** Custom tags by id, small enough to hand to the browser. */
export type TagBook = Record<string, string>

/** How often each tag is on a game (the `tag_usage` view). */
export interface TagUse { kind: TagKind; ref: string; n: number }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const isTagId = (ref: string) => UUID.test(ref)
export const autoTags = (kind: TagKind) => (kind === 'loss' ? LOSS_TAGS : WIN_TAGS)
export const isAutoTag = (kind: TagKind, ref: string) => autoTags(kind).includes(ref)

/** A new tag typed into a game's pop-up, before it is saved and given an id. */
export const NEW_TAG = 'new:'

export function tagBook(custom: CustomTag[]): TagBook {
  return Object.fromEntries(custom.map((t) => [t.id, t.name]))
}

/**
 * What to show for a tag on a game. A custom tag that has since been deleted gives null. A plain name that
 * isn't an auto tag (saved before custom tags had ids) shows as it is.
 */
export function tagInfo(kind: TagKind, ref: string, book: TagBook): TagInfo | null {
  if (isAutoTag(kind, ref)) return { ref, name: ref, auto: true }
  if (book[ref] !== undefined) return { ref, name: book[ref], auto: false }
  if (isTagId(ref)) return null
  return { ref, name: ref.startsWith(NEW_TAG) ? ref.slice(NEW_TAG.length) : ref, auto: false }
}

/** A game's tags, ready to draw. */
export const tagInfos = (kind: TagKind, refs: string[], book: TagBook) =>
  refs.map((r) => tagInfo(kind, r, book)).filter((t): t is TagInfo => t !== null)

/** Tidy a typed tag name: single spaces, capital first letter. */
export function cleanTagName(s: string) {
  const t = s.trim().replace(/\s+/g, ' ')
  return t ? t[0].toUpperCase() + t.slice(1) : ''
}

/** Reasons to offer when tagging a game: the auto ones plus all custom ones, most used first. */
export function knownTags(usage: TagUse[], custom: CustomTag[]): Record<TagKind, TagInfo[]> {
  const book = tagBook(custom)
  const list = (kind: TagKind) => {
    const use = new Map<string, number>([...autoTags(kind), ...custom.filter((t) => t.kind === kind).map((t) => t.id)].map((r) => [r, 0]))
    for (const u of usage) if (u.kind === kind && use.has(u.ref)) use.set(u.ref, u.n)
    return [...use.entries()].sort((a, b) => b[1] - a[1]).map(([r]) => tagInfo(kind, r, book)!)
  }
  return { loss: list('loss'), win: list('win') }
}
