import { cache } from 'react'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

export async function supabaseServer() {
  const store = await cookies()
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options))
        } catch {
          // called from a Server Component; middleware refreshes the session instead
        }
      },
    },
  })
}

/**
 * The signed-in user, or null. Checked once per request (the layout and the page share it), and from the
 * session's signed token rather than a trip to Supabase Auth: the project signs with an asymmetric key, so
 * getClaims verifies the token locally against the cached public key. The proxy has already refreshed the
 * session and turned away anyone signed out.
 */
export const currentUser = cache(async () => {
  const supabase = await supabaseServer()
  const { data } = await supabase.auth.getClaims()
  const c = data?.claims
  const meta = (c?.user_metadata ?? {}) as { hide_opponent_names?: boolean }
  return c?.sub
    ? { supabase, user: { id: c.sub, email: (c.email as string | undefined) ?? '', hideOpponentNames: meta.hide_opponent_names === true } }
    : { supabase, user: null }
})

/** The signed-in user and a client acting as them; sends anyone else to /login. */
export async function requireUser() {
  const { supabase, user } = await currentUser()
  if (!user) redirect('/login')
  return { supabase, user }
}
