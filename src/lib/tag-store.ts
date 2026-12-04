import type { SupabaseClient } from '@supabase/supabase-js'
import { autoTags, cleanTagName, isAutoTag, isTagId, NEW_TAG, type CustomTag, type TagKind, type TagUse } from './tags'

/** The user's custom tags, A to Z. */
export async function loadCustomTags(supabase: SupabaseClient): Promise<CustomTag[]> {
  const { data, error } = await supabase.from('custom_tags').select('id, kind, name').order('name')
  if (error) throw new Error(error.message)
  return (data ?? []) as CustomTag[]
}

/** How many games each tag is on. */
export async function loadTagUsage(supabase: SupabaseClient): Promise<TagUse[]> {
  const { data, error } = await supabase.from('tag_usage').select('kind, ref, n')
  if (error) throw new Error(error.message)
  return (data ?? []) as TagUse[]
}

/**
 * Turn the tags chosen for games into what is stored: auto tags by name, custom tags by id. A typed name
 * (a new tag from the pop-up, or a name from an import) becomes the auto or custom tag of that name, any
 * case, and a custom tag is made for a name that is new. Each game's list comes back without repeats.
 */
export async function storeTagRefs(supabase: SupabaseClient, lists: { kind: TagKind; refs: string[] }[]): Promise<string[][]> {
  const custom = await loadCustomTags(supabase)
  const byName = new Map(custom.map((t) => [`${t.kind}|${t.name.toLowerCase()}`, t.id]))
  const ids = new Set(custom.map((t) => `${t.kind}|${t.id}`))
  const named = (kind: TagKind, ref: string) => cleanTagName(ref.startsWith(NEW_TAG) ? ref.slice(NEW_TAG.length) : ref).slice(0, 40)

  // names that are neither an auto tag nor an existing custom tag
  const missing = new Map<string, { kind: TagKind; name: string }>()
  for (const { kind, refs } of lists) for (const ref of refs) {
    if (isAutoTag(kind, ref) || ids.has(`${kind}|${ref}`) || isTagId(ref)) continue
    const name = named(kind, ref)
    const key = `${kind}|${name.toLowerCase()}`
    if (name && !autoTags(kind).some((a) => a.toLowerCase() === name.toLowerCase()) && !byName.has(key)) missing.set(key, { kind, name })
  }
  if (missing.size) {
    const { data, error } = await supabase.from('custom_tags').insert([...missing.values()]).select('id, kind, name')
    // a tag made in another tab meanwhile: read them all again
    const made = error ? await loadCustomTags(supabase) : (data as CustomTag[])
    for (const t of made) byName.set(`${t.kind}|${t.name.toLowerCase()}`, t.id)
  }

  return lists.map(({ kind, refs }) => {
    const out: string[] = []
    for (const ref of refs) {
      let r: string | undefined = ref
      if (isAutoTag(kind, ref) || ids.has(`${kind}|${ref}`)) r = ref
      else if (isTagId(ref)) r = undefined   // a deleted tag, or another kind's
      else {
        const name = named(kind, ref)
        r = autoTags(kind).find((a) => a.toLowerCase() === name.toLowerCase()) ?? byName.get(`${kind}|${name.toLowerCase()}`)
      }
      if (r && !out.includes(r)) out.push(r)
    }
    return out
  })
}
