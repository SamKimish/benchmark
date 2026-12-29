import Link from 'next/link'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { supabaseServer } from '@/lib/supabase/server'
import { allow, clientIp, emailKey, LIMITS } from '@/lib/rate-limit'
import SubmitButton from '@/components/SubmitButton'

const SLOW_DOWN = '/login?error=Too+many+tries.+Wait+15+minutes+and+try+again.'

async function sendLink(form: FormData) {
  'use server'
  const email = String(form.get('email') ?? '').trim().toLowerCase()
  const password = String(form.get('password') ?? '')
  const supabase = await supabaseServer()
  if (!(await allow(supabase, LIMITS.authIp, { subject: `ip:${await clientIp()}` }))) redirect(SLOW_DOWN)
  if (email && !(await allow(supabase, LIMITS.authEmail, { subject: `email:${emailKey(email)}` }))) redirect(SLOW_DOWN)
  // Say the same thing either way, so the form doesn't reveal who has an account
  if (password) {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    redirect(error ? '/login?error=Wrong+email+or+password' : '/')
  }
  if (email) {
    const h = await headers()
    const origin = `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('host')}`
    // existing accounts only: new accounts are made on /signup with an invite code
    const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: `${origin}/auth/callback` } })
    // an address with no account gets the same answer as one with an account
    if (error && error.code !== 'otp_disabled' && error.code !== 'signup_disabled' && error.code !== 'user_not_found') {
      redirect(`/login?error=${encodeURIComponent(error.code === 'over_email_send_rate_limit' ? 'Too many sign-in emails just now. Try again in a few minutes.' : error.message)}`)
    }
  }
  redirect('/login?sent=1')
}

export default async function Login({ searchParams }: { searchParams: Promise<{ sent?: string; error?: string }> }) {
  const q = await searchParams
  return (
    <div className="panel form" style={{ margin: '40px auto' }}>
      <h1>Sign in</h1>
      {q.sent ? (
        <p>If that address has an account, a sign-in link is on its way. Open it on this device.</p>
      ) : (
        <form action={sendLink} className="form">
          <label>Email<input name="email" type="email" required autoComplete="email" /></label>
          <label>Password <span className="small">(leave empty to get a sign-in link by email)</span>
            <input name="password" type="password" autoComplete="current-password" /></label>
          <SubmitButton pending="Signing in…">Sign in</SubmitButton>
        </form>
      )}
      {q.error && <p className="error">{q.error}</p>}
      <p className="small muted">New here? BenchMark is invite-only for now. <Link href="/signup">Got an invite code?</Link></p>
    </div>
  )
}
