import { cache } from 'react'
import { createClient } from '@supabase/supabase-js'
import { prettyArch } from '@/lib/format'
import type { ShareSnapshot } from '@/lib/share'

/** A shared game, read with the public key through the one function that serves share links. */
export const loadShare = cache(async (token: string) => {
  if (!/^[\w-]{20,64}$/.test(token)) return null
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data, error } = await supabase.rpc('shared_game', { share_token: token })
  if (error || !data) return null
  return { supabase, snap: (data as { snapshot: ShareSnapshot }).snapshot }
})

export const myDeck = (s: ShareSnapshot) => (s.deck ? s.deck.name : prettyArch(s.my_archetype))
