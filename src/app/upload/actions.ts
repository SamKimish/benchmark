'use server'
import { revalidatePath } from 'next/cache'
import { requireUser } from '@/lib/supabase/server'
import { gameRow, logHash } from '@/lib/games'
import { LogError } from '@/lib/parser'
import type { NewDeck } from '@/lib/training-court'
import { deckSprites, spritesOf } from '@/lib/archetypes'
import type { Deck } from '@/lib/types'
import { storeTagRefs } from '@/lib/tag-store'
import { attackersByDeck } from '@/lib/deck-plans'
import { allow, LIMITS } from '@/lib/rate-limit'
import { reportFailure, reportWarnings } from '@/lib/parse-report'
import { loadLearnedDecks } from '@/lib/feedback-store'

export interface UploadItem {
  log: string
  playedAt: string
  deckId: string | null
  oppArchetype: string | null
  result: 'W' | 'L' | null
  /** loss and win reasons chosen by the user; the parser's guesses when left out */
  tags?: string[]
  winTags?: string[]
  source?: 'upload' | 'training-court'
  sourceId?: string
}

const SLUGS = /^[a-z0-9-]+(,[a-z0-9-]+)*$/
const cleanDeck = (d: NewDeck): NewDeck | null =>
  typeof d?.name === 'string' && d.name.trim() && d.name.length <= 80 && typeof d.version === 'string' && d.version.length <= 20
  && typeof d.archetype === 'string' && SLUGS.test(d.archetype)
    ? { name: d.name.trim(), version: d.version, version_order: Number(d.version_order) || 1, archetype: d.archetype,
        basics: typeof d.basics === 'number' ? d.basics : undefined, active: d.active !== false,
        decklist: typeof d.decklist === 'string' ? d.decklist.slice(0, 5000) : '' }
    : null

/**
 * Make sure the decks that Training Court games are filed under exist, and return all decks. `wanted`
 * is the import's own decks (tcDeckPlan), so an import never leaves empty decks behind.
 */
export async function ensureTrainingCourtDecks(wantedDecks: NewDeck[]): Promise<Deck[]> {
  const { supabase } = await requireUser()
  const { data: have } = await supabase.from('decks').select('name, version, line_id')
  const wanted = wantedDecks.slice(0, 200).map(cleanDeck).filter((d): d is NewDeck => !!d)
  const missing = wanted.filter((d) => !(have ?? []).some((h) => h.name === d.name && h.version === d.version))
  if (missing.length) {
    // versions of one deck share a line, so the deck page shows them as one list's history
    const lines = new Map<string, string>((have ?? []).filter((h) => h.line_id).map((h) => [h.name, h.line_id]))
    const rows = missing.map((d) => {
      if (!lines.has(d.name)) lines.set(d.name, crypto.randomUUID())
      return { ...d, sprites: deckSprites(d.archetype), decklist: d.decklist ?? '', basics: d.basics ?? null, active: d.active ?? true, line_id: lines.get(d.name) }
    })
    const { error } = await supabase.from('decks').insert(rows)
    if (error) throw new Error(error.message)
    revalidatePath('/decks')
  }
  const { data } = await supabase.from('decks').select('*').eq('active', true).order('name').order('version_order', { ascending: false })
  const { data: all } = await supabase.from('decks').select('*').eq('active', false).order('name').order('version_order', { ascending: false })
  return [...(data ?? []), ...(all ?? [])] as Deck[]
}

/** Saves games, skipping any already saved. `ids` are the newly saved games' ids. */
export async function saveGames(items: UploadItem[]): Promise<{ saved: number; duplicates: number; errors: string[]; ids: string[] }> {
  const { supabase } = await requireUser()
  if (items.length > 500) return { saved: 0, duplicates: 0, errors: ['Send at most 500 games at a time.'], ids: [] }
  if (!(await allow(supabase, LIMITS.upload, { cost: Math.max(1, items.length) }))) {
    return { saved: 0, duplicates: 0, errors: ["That's a lot of games in one hour. Wait a while and try again."], ids: [] }
  }
  const [{ data: decks }, learned] = await Promise.all([supabase.from('decks').select('id, archetype, sprites'), loadLearnedDecks(supabase)])
  const arch = new Map((decks ?? []).map((d) => [d.id, d.archetype as string | null]))
  // each game keeps the sprites its deck had when it was saved
  const sprites = new Map((decks ?? []).map((d) => [d.id, spritesOf(d as Pick<Deck, 'archetype' | 'sprites'>)]))
  const attackers = await attackersByDeck(supabase, items.map((it) => it.deckId))
  const rows = []
  const errors: string[] = []
  for (const [i, it] of items.entries()) {
    try {
      // parsed again here: the browser's preview is only a preview
      const r = gameRow(it.log, it.deckId ? arch.get(it.deckId) : undefined, it.deckId ? attackers.get(it.deckId) : undefined)
      reportWarnings('upload', r.stats)
      // a deck the parser guessed that this player has corrected the same way before takes their correction
      const given = it.oppArchetype?.trim()
      const taught = (!given || given === r.opp_archetype) && r.opp_archetype ? learned.get(r.opp_archetype) : undefined
      rows.push({
        ...r,
        ...(taught ? { stats: { ...r.stats, opp_learned: true } } : {}),
        deck_id: it.deckId && arch.has(it.deckId) ? it.deckId : null,
        my_sprites: (it.deckId && sprites.get(it.deckId)) || [],
        played_at: new Date(it.playedAt).toISOString(),
        result: it.result ?? r.result,
        opp_archetype: taught ?? (given || r.opp_archetype),
        ...(it.tags ? { tags: it.tags } : {}),
        ...(it.winTags ? { win_tags: it.winTags } : {}),
        source: it.source ?? 'upload',
        source_id: it.sourceId ?? null,
      })
    } catch (e) {
      reportFailure('upload', e)
      errors.push(`Game ${i + 1}: ${e instanceof LogError ? e.message : 'could not be read'}`)
    }
  }
  if (!rows.length) return { saved: 0, duplicates: 0, errors, ids: [] }
  // tags typed or imported by name are stored as the auto or custom tag of that name
  const stored = await storeTagRefs(supabase, rows.flatMap((r) => [{ kind: 'loss' as const, refs: r.tags }, { kind: 'win' as const, refs: r.win_tags }]))
  rows.forEach((r, i) => { r.tags = stored[2 * i]; r.win_tags = stored[2 * i + 1] })
  const { data, error } = await supabase
    .from('games')
    .upsert(rows, { onConflict: 'user_id,log_hash', ignoreDuplicates: true })
    .select('id')
  if (error) return { saved: 0, duplicates: 0, errors: [...errors, error.message], ids: [] }
  revalidatePath('/')
  return { saved: data.length, duplicates: rows.length - data.length, errors, ids: data.map((d) => d.id as string) }
}

/** Saves one pasted game and returns its id, or the id of the same game saved before. */
export async function savePastedGame(item: UploadItem): Promise<{ id?: string; duplicate?: boolean; error?: string }> {
  const r = await saveGames([item])
  if (r.errors.length) return { error: r.errors[0] }
  if (r.ids[0]) return { id: r.ids[0] }
  const { supabase } = await requireUser()
  const { data } = await supabase.from('games').select('id').eq('log_hash', logHash(item.log)).maybeSingle()
  return { id: data?.id as string | undefined, duplicate: true }
}
