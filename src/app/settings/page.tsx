import Link from 'next/link'
import { redirect } from 'next/navigation'
import { requireUser } from '@/lib/supabase/server'
import SubmitButton from '@/components/SubmitButton'
import { loadCustomTags, loadTagUsage } from '@/lib/tag-store'
import TagSettings from './TagSettings'
import { headers } from 'next/headers'
import { createInvite, deleteAccount, revokeInvite, setHideOpponentNames } from './account-actions'
import CopyButton from './CopyButton'

interface Invite { code: string; note: string | null; max_uses: number; uses: number; expires_at: string | null; revoked: boolean; created_at: string }

async function changePassword(form: FormData) {
  'use server'
  const password = String(form.get('password') ?? '')
  if (password.length < 8) redirect('/settings?error=Use+at+least+8+characters')
  if (password !== String(form.get('confirm') ?? '')) redirect('/settings?error=The+passwords+don%27t+match')
  const { supabase } = await requireUser()
  const { error } = await supabase.auth.updateUser({ password })
  redirect(error ? `/settings?error=${encodeURIComponent(error.message)}` : '/settings?saved=1')
}

interface MetricRow { week_start: string; active_users: number; games_pasted: number; per_active_user: number; signed_up: number }

/** The beta's one number, games pasted per active user per week (admins only). */
function BetaMetric({ rows }: { rows: MetricRow[] }) {
  const wk = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
  return (
    <div className="panel" style={{ marginTop: 16 }}>
      <h2 style={{ marginTop: 0 }}>Beta: games pasted per active user</h2>
      <p className="muted small">Every account, by the UK week games were pasted or uploaded (Training Court imports don’t count). Active = pasted at least one game that week. Only admins see this.</p>
      <div className="table-wrap">
        <table className="data">
          <thead><tr><th>Week of</th><th className="num">Per active user</th><th className="num">Active users</th><th className="num">Games pasted</th><th className="num">Accounts</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.week_start}>
                <td>{wk(r.week_start)}</td><td className="num"><strong>{Number(r.per_active_user).toFixed(1)}</strong></td>
                <td className="num">{r.active_users}</td><td className="num">{r.games_pasted}</td><td className="num muted">{r.signed_up}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default async function Settings({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string; privacy?: string }> }) {
  const q = await searchParams
  const { supabase, user } = await requireUser()
  const [{ count: games }, { count: decks }, custom, usage, { data: admin }, { data: invites }, { data: metric }] = await Promise.all([
    supabase.from('games').select('id', { count: 'exact', head: true }),
    supabase.from('decks').select('id', { count: 'exact', head: true }).eq('active', true),
    loadCustomTags(supabase), loadTagUsage(supabase),
    // no admins table yet (the migration hasn't been run) reads as not an admin
    supabase.from('admins').select('user_id').eq('user_id', user.id).maybeSingle(),
    supabase.from('invite_codes').select('*').order('created_at', { ascending: false }).limit(50),
    // admins only; anyone else gets an error and sees nothing
    supabase.rpc('beta_weekly_metric', { weeks: 8 }),
  ])
  const h = await headers()
  const origin = `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('host')}`
  const now = Date.now()
  const uses = { loss: {} as Record<string, number>, win: {} as Record<string, number> }
  for (const u of usage) uses[u.kind][u.ref] = u.n
  return (
    <>
      <h1>Settings</h1>
      {q.error && <p className="error" role="alert">{q.error}</p>}
      <div className="panel form">
        <h2 style={{ marginTop: 0 }}>Account</h2>
        <p>Signed in as <strong>{user.email}</strong></p>
        <p className="muted small">{games ?? 0} games and {decks ?? 0} decks saved.</p>
      </div>
      <div id="privacy" className="panel form" style={{ marginTop: 16 }}>
        <h2 style={{ marginTop: 0 }}>Privacy</h2>
        <form action={setHideOpponentNames} className="form">
          <label className="inline"><input type="checkbox" name="hide" defaultChecked={user.hideOpponentNames} /> Hide opponents&apos; names</label>
          <p className="small muted" style={{ margin: 0 }}>
            Shows &ldquo;Opponent&rdquo; instead of their TCG Live username on the match log, game pages, game logs and
            tournaments. Handy for screenshots and streaming. The saved logs aren&apos;t changed.
          </p>
          <SubmitButton pending="Saving…">Save</SubmitButton>
        </form>
        {q.privacy && <p>Saved.</p>}
        <p className="small">
          <a href="/settings/export" className="button secondary" download>Export my data</a>{' '}
          <span className="muted">Every deck, game (with its full log), tournament and tag, as a JSON file.</span>
        </p>
        <p className="small muted">How your data is used: <Link href="/privacy">privacy policy</Link>.</p>
      </div>
      {admin && (
        <div id="invites" className="panel form" style={{ marginTop: 16, maxWidth: 'none' }}>
          <h2 style={{ marginTop: 0 }}>Invites</h2>
          <p className="small muted" style={{ margin: 0 }}>New accounts need one of these codes. Only you can see this section.</p>
          <form action={createInvite} className="row">
            <label className="grow">Who it&apos;s for<input name="note" maxLength={200} placeholder="e.g. testing team" /></label>
            <label>Uses<input name="uses" type="number" min={1} max={1000} defaultValue={1} style={{ width: 80 }} /></label>
            <label>Expires in days<input name="days" type="number" min={0} max={365} defaultValue={14} style={{ width: 90 }} /></label>
            <SubmitButton pending="Making…">New invite code</SubmitButton>
          </form>
          {(invites as Invite[] | null)?.length ? (
            <div className="table-wrap invite-table">
              <table>
                <thead><tr><th>Code</th><th>For</th><th>Used</th><th>Expires</th><th /></tr></thead>
                <tbody>
                  {(invites as Invite[]).map((i) => {
                    const dead = i.revoked || i.uses >= i.max_uses || (i.expires_at !== null && Date.parse(i.expires_at) < now)
                    return (
                      <tr key={i.code} className={dead ? 'muted' : ''}>
                        <td><code>{i.code}</code></td>
                        <td className="wrap">{i.note ?? ''}</td>
                        <td>{i.uses} of {i.max_uses}</td>
                        <td>{i.revoked ? 'Revoked' : i.expires_at ? new Date(i.expires_at).toLocaleDateString('en-GB') : 'Never'}</td>
                        <td>
                          {!dead && <CopyButton text={`${origin}/signup?invite=${i.code}`} label="Copy link" />}{' '}
                          {!dead && <form action={revokeInvite} style={{ display: 'inline' }}><input type="hidden" name="code" value={i.code} /><button type="submit" className="link">Revoke</button></form>}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : <p className="small muted">No invite codes yet.</p>}
        </div>
      )}
      <div id="tags" style={{ marginTop: 16 }}><TagSettings custom={custom} uses={uses} /></div>
      <div className="panel form" style={{ marginTop: 16 }}>
        <h2 style={{ marginTop: 0 }}>Change password</h2>
        <form action={changePassword} className="form">
          <label>New password<input name="password" type="password" required minLength={8} autoComplete="new-password" /></label>
          <label>Confirm<input name="confirm" type="password" required minLength={8} autoComplete="new-password" /></label>
          <SubmitButton pending="Saving…">Save password</SubmitButton>
        </form>
        {q.saved && <p>Password changed.</p>}
      </div>
      {Array.isArray(metric) && metric.length > 0 && <BetaMetric rows={metric as MetricRow[]} />}
      <div className="panel form" style={{ marginTop: 16 }}>
        <h2 style={{ marginTop: 0 }}>Import</h2>
        <p className="small">To bring games over from Training Court, drop its JSON export on the <Link href="/upload">Upload</Link> page.</p>
      </div>
      <div id="delete" className="panel form" style={{ marginTop: 16 }}>
        <h2 style={{ marginTop: 0 }}>Delete my account</h2>
        <p className="small">
          This deletes your account and every deck, game, tournament and tag in it, straight away. It can&apos;t be undone,
          so <a href="/settings/export" download>export your data</a> first if you might want it.
        </p>
        <form action={deleteAccount} className="form">
          <label>Type your email to confirm<input name="confirm" type="email" required autoComplete="off" placeholder={user.email} /></label>
          <SubmitButton pending="Deleting…" className="danger">Delete my account</SubmitButton>
        </form>
      </div>
    </>
  )
}
