'use server'
import { revalidatePath } from 'next/cache'
import { requireUser } from '@/lib/supabase/server'
import { gameRow, PARSER_VERSION } from '@/lib/games'
import { baseArchetype, isHammer } from '@/lib/parser'
import { prettyArch } from '@/lib/format'
import { spritesOf } from '@/lib/archetypes'
import { storeTagRefs } from '@/lib/tag-store'
import { isAutoTag } from '@/lib/tags'
import { attackersByDeck } from '@/lib/deck-plans'
import { reportFailure, reportWarnings } from '@/lib/parse-report'
import { feedbackFor, rejected, type Feedback } from '@/lib/feedback'
import { loadLearnedDecks } from '@/lib/feedback-store'
import type { SupabaseClient } from '@supabase/supabase-js'

/** Saved best-effort: a missing table (migration not run yet) must not stop the edit itself. */
async function saveFeedback(supabase: SupabaseClient, rows: Feedback[]) {
  if (!rows.length) return
  const { error } = await supabase.from('parser_feedback').insert(rows)
  if (error) console.warn(JSON.stringify({ event: 'parser_feedback_failed', error: error.message }))
}

export interface GameEdit { deckId: string | null; oppArchetype: string | null; result: 'W' | 'L'; tags: string[]; winTags: string[] }

/** Change what a saved game is filed as: deck, opponent's deck, result, and loss and win reasons. */
export async function updateGame(id: string, edit: GameEdit): Promise<{ error?: string }> {
  const { supabase } = await requireUser()
  // a deck id from the browser must be one of this user's own decks: foreign keys don't go through row-level security
  if (edit.deckId) {
    const { data: own } = await supabase.from('decks').select('id').eq('id', edit.deckId).maybeSingle()
    if (!own) return { error: 'That deck no longer exists.' }
  }
  // new custom tags typed in the pop-up are made here, and every tag is stored by id
  const [tags, winTags] = await storeTagRefs(supabase, [{ kind: 'loss', refs: edit.tags }, { kind: 'win', refs: edit.winTags }])
  const patch: Record<string, unknown> = {
    deck_id: edit.deckId, opp_archetype: edit.oppArchetype?.trim() || null, result: edit.result,
    tags, win_tags: winTags,
  }
  const { data: game } = await supabase.from('games').select('log, deck_id, tags, win_tags, opp_archetype, stats').eq('id', id).single()
  if (game && game.deck_id !== edit.deckId) {
    // a different deck can mean a different game plan, so the stats are worked out again
    const { data: deck } = edit.deckId ? await supabase.from('decks').select('archetype, sprites').eq('id', edit.deckId).single() : { data: null }
    const attackers = await attackersByDeck(supabase, [edit.deckId])
    const r = gameRow(game.log, deck?.archetype, edit.deckId ? attackers.get(edit.deckId) : undefined)
    reportWarnings('redeck', r.stats)
    // and the game takes the new deck's sprites
    Object.assign(patch, { stats: r.stats, my_archetype: r.my_archetype, my_sprites: deck ? spritesOf(deck) : [] })
  }
  // a deck picked by hand is no longer one the parser learned
  if (game?.stats?.opp_learned && patch.opp_archetype !== game.opp_archetype)
    patch.stats = { ...((patch.stats as object | undefined) ?? game.stats), opp_learned: false }
  const { error } = await supabase.from('games').update(patch).eq('id', id)
  if (error) return { error: error.message }
  if (game) await saveFeedback(supabase, feedbackFor(id, game, { tags, win_tags: winTags, opp_archetype: patch.opp_archetype as string | null }, game.stats ?? {}, PARSER_VERSION))
  revalidatePath('/')
  revalidatePath(`/games/${id}`)
  return {}
}

/** One tap on an auto tag's "that's wrong": take it off the game and remember that it was wrong. */
export async function rejectTag(id: string, kind: 'loss' | 'win', tag: string): Promise<{ error?: string }> {
  const { supabase } = await requireUser()
  const { data: game, error: readError } = await supabase.from('games').select('tags, win_tags, opp_archetype, stats').eq('id', id).single()
  if (readError || !game) return { error: readError?.message ?? 'Game not found' }
  const after = {
    tags: kind === 'loss' ? (game.tags as string[]).filter((t) => t !== tag) : game.tags,
    win_tags: kind === 'win' ? (game.win_tags as string[]).filter((t) => t !== tag) : game.win_tags,
    opp_archetype: game.opp_archetype,
  }
  const { error } = await supabase.from('games').update({ tags: after.tags, win_tags: after.win_tags }).eq('id', id)
  if (error) return { error: error.message }
  await saveFeedback(supabase, feedbackFor(id, game, after, game.stats ?? {}, PARSER_VERSION))
  revalidatePath('/')
  revalidatePath(`/games/${id}`)
  return {}
}

export async function saveNotes(id: string, notes: string): Promise<{ error?: string }> {
  const { supabase } = await requireUser()
  const { error } = await supabase.from('games').update({ notes }).eq('id', id)
  return error ? { error: error.message } : {}
}

export async function deleteGame(id: string): Promise<{ error?: string }> {
  const { supabase } = await requireUser()
  const { error } = await supabase.from('games').delete().eq('id', id)
  if (error) return { error: error.message }
  revalidatePath('/')
  return {}
}

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((t) => b.includes(t))

/**
 * Run saved games through the current parser again, a batch at a time: new stats and win reasons,
 * and the Hammer version of opponents' decks. Anything the user chose by hand (loss reasons, the
 * opponent's deck, custom win reasons) is kept; only the parser's own guesses are replaced.
 */
export async function reanalyseGames(): Promise<{ done: number; left: number; error?: string }> {
  const { supabase } = await requireUser()
  const [{ data: decks }, { data: games, error }] = await Promise.all([
    supabase.from('decks').select('id, archetype'),
    supabase.from('games').select('id, log, deck_id, result, tags, win_tags, opp_archetype, stats')
      .lt('parser_version', PARSER_VERSION).limit(100),
  ])
  if (error) return { done: 0, left: 0, error: error.message }
  const arch = new Map((decks ?? []).map((d) => [d.id, d.archetype as string | null]))
  const attackers = await attackersByDeck(supabase, (games ?? []).map((g) => g.deck_id))
  // auto tags the user said were wrong stay off (no rows when the feedback table isn't there yet)
  const ids = (games ?? []).map((g) => g.id)
  const { data: fb } = ids.length ? await supabase.from('parser_feedback').select('game_id, kind, guess').in('game_id', ids) : { data: [] }
  const learned = await loadLearnedDecks(supabase)
  const wrong = (gameId: string) => rejected((fb ?? []).filter((f) => f.game_id === gameId))
  const failed: string[] = []
  for (let i = 0; i < (games ?? []).length; i += 20) {
    await Promise.all(games!.slice(i, i + 20).map(async (g) => {
      let r
      try { r = gameRow(g.log, g.deck_id ? arch.get(g.deck_id) : undefined, g.deck_id ? attackers.get(g.deck_id) : undefined) } catch (e) {
        reportFailure('reanalyse', e)
        // a log the parser can't read any more: mark it done so it isn't retried forever
        await supabase.from('games').update({ parser_version: PARSER_VERSION }).eq('id', g.id)
        return
      }
      reportWarnings('reanalyse', r.stats)
      const old = (g.stats ?? {}) as { tags?: string[]; opp_archetype?: string | null; opp_learned?: boolean }
      const no = wrong(g.id)
      r.tags = r.tags.filter((t) => !no.loss.has(t))
      r.win_tags = r.win_tags.filter((t) => !no.win.has(t))
      const handTagged = g.result === 'L' && !sameSet(g.tags ?? [], old.tags ?? [])
      const opp = g.opp_archetype as string | null
      const hammerOf = isHammer(r.opp_archetype) && !isHammer(opp) && prettyArch(baseArchetype(r.opp_archetype)) === prettyArch(opp)
      // the parser's guess (or one it learned) is replaced; a deck the user picked is kept
      const guessed = hammerOf || !opp || opp === old.opp_archetype || !!old.opp_learned
      const taught = r.opp_archetype ? learned.get(r.opp_archetype) : undefined
      const { error } = await supabase.from('games').update({
        my_archetype: r.my_archetype,
        opp_archetype: guessed ? taught ?? r.opp_archetype : opp,
        tags: handTagged ? g.tags : r.tags,
        // the parser's win reasons, and any custom ones the user added
        win_tags: [...r.win_tags, ...((g.win_tags ?? []) as string[]).filter((t) => !isAutoTag('win', t))],
        end_reason: r.end_reason,
        stats: taught && guessed ? { ...r.stats, opp_learned: true } : r.stats,
        parser_version: PARSER_VERSION,
      }).eq('id', g.id)
      if (error) failed.push(error.message)
    }))
  }
  if (failed.length) return { done: 0, left: 0, error: failed[0] }
  const { count } = await supabase.from('games').select('id', { count: 'exact', head: true }).lt('parser_version', PARSER_VERSION)
  revalidatePath('/')
  return { done: games?.length ?? 0, left: count ?? 0 }
}
