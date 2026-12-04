'use server'
import { revalidatePath } from 'next/cache'
import { requireUser } from '@/lib/supabase/server'
import { loadCustomTags } from '@/lib/tag-store'
import { autoTags, cleanTagName, isAutoTag, type TagKind } from '@/lib/tags'

type Result = { error?: string }

/** Every page that draws tags. */
const refresh = () => revalidatePath('/', 'layout')

/** Why a name can't be used for a tag of this kind, if it can't. `self` is the tag being renamed. */
async function nameProblem(kind: TagKind, name: string, self?: string): Promise<string | undefined> {
  if (!name) return 'Give the tag a name.'
  if (name.length > 40) return 'Keep it to 40 characters.'
  if (autoTags(kind).some((a) => a.toLowerCase() === name.toLowerCase())) return `"${name}" is already an auto tag. Merge into it instead.`
  const { supabase } = await requireUser()
  const clash = (await loadCustomTags(supabase)).find((t) => t.kind === kind && t.id !== self && t.name.toLowerCase() === name.toLowerCase())
  if (clash) return `You already have "${clash.name}". Merge into it instead.`
}

export async function createTag(kind: TagKind, raw: string): Promise<Result> {
  if (kind !== 'loss' && kind !== 'win') return { error: 'Unknown kind of tag.' }
  const name = cleanTagName(raw)
  const problem = await nameProblem(kind, name)
  if (problem) return { error: problem }
  const { supabase } = await requireUser()
  const { error } = await supabase.from('custom_tags').insert({ kind, name })
  if (error) return { error: error.message }
  refresh()
  return {}
}

/** Games hold the tag's id, so the new name shows on every game at once. */
export async function renameTag(id: string, raw: string): Promise<Result> {
  const { supabase } = await requireUser()
  const { data: tag } = await supabase.from('custom_tags').select('kind').eq('id', id).maybeSingle()
  if (!tag) return { error: 'That tag no longer exists.' }
  const name = cleanTagName(raw)
  const problem = await nameProblem(tag.kind as TagKind, name, id)
  if (problem) return { error: problem }
  const { error } = await supabase.from('custom_tags').update({ name }).eq('id', id)
  if (error) return { error: error.message }
  refresh()
  return {}
}

/** Move every game from one custom tag to another tag of the same kind, then drop the first. */
export async function mergeTag(id: string, into: string): Promise<Result> {
  const { supabase } = await requireUser()
  const custom = await loadCustomTags(supabase)
  const from = custom.find((t) => t.id === id)
  if (!from) return { error: 'That tag no longer exists.' }
  if (!isAutoTag(from.kind, into) && !custom.some((t) => t.id === into && t.kind === from.kind && t.id !== id)) {
    return { error: `Pick another ${from.kind === 'loss' ? 'loss' : 'win'} reason to merge into.` }
  }
  const { error } = await supabase.rpc('merge_custom_tag', { tag: id, into_ref: into })
  if (error) return { error: error.message }
  refresh()
  return {}
}

/** Off every game, then gone. */
export async function deleteTag(id: string): Promise<Result> {
  const { supabase } = await requireUser()
  const { error } = await supabase.rpc('delete_custom_tag', { tag: id })
  if (error) return { error: error.message }
  refresh()
  return {}
}
