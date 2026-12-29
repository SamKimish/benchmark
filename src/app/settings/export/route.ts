import { NextResponse } from 'next/server'
import { currentUser } from '@/lib/supabase/server'

const PAGE = 1000

/** Every row of one of the user's tables, a page at a time (the API returns at most 1,000 rows a call). */
async function all(supabase: Awaited<ReturnType<typeof currentUser>>['supabase'], table: string, order: string) {
  const rows: unknown[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from(table).select('*').order(order).order('id').range(from, from + PAGE - 1)
    if (error) throw new Error(`${table}: ${error.message}`)
    rows.push(...data)
    if (data.length < PAGE) return rows
  }
}

/** "Export my data": everything BenchMark holds for the signed-in user, as one JSON file. */
export async function GET() {
  const { supabase, user } = await currentUser()
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  try {
    const [decks, games, tournaments, customTags] = await Promise.all([
      all(supabase, 'decks', 'created_at'), all(supabase, 'games', 'played_at'),
      all(supabase, 'tournaments', 'start_date'), all(supabase, 'custom_tags', 'created_at'),
    ])
    const body = JSON.stringify({
      exported_at: new Date().toISOString(),
      account: { id: user.id, email: user.email, hide_opponent_names: user.hideOpponentNames },
      decks, games, tournaments, custom_tags: customTags,
    }, null, 2)
    return new NextResponse(body, {
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'content-disposition': `attachment; filename="benchmark-export-${new Date().toISOString().slice(0, 10)}.json"`,
        'cache-control': 'no-store',
      },
    })
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 })
  }
}
