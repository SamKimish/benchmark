import Link from 'next/link'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { supabaseServer } from '@/lib/supabase/server'
import { allow, clientIp, emailKey, LIMITS } from '@/lib/rate-limit'
import SubmitButton from '@/components/SubmitButton'

const back = (code: string, error: string) => `/signup?${new URLSearchParams({ ...(code ? { invite: code } : {}), error })}`

async function signUp(form: FormData) {
  'use server'
  const email = String(form.get('email') ?? '').trim().toLowerCase()
  const code = String(form.get('code') ?? '').trim().toUpperCase()
  if (!email || !code) redirect(back(code, 'Enter your email and invite code.'))
  if (!form.get('agree')) redirect(back(code, 'Tick the box to say you have read the privacy policy.'))
  const supabase = await supabaseServer()
  if (!(await allow(supabase, LIMITS.authIp, { subject: `ip:${await clientIp()}` }))
    || !(await allow(supabase, LIMITS.authEmail, { subject: `email:${emailKey(email)}` }))) {
    redirect(back(code, 'Too many tries. Wait 15 minutes and try again.'))
  }
  const h = await headers()
  const origin = `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('host')}`
  // The invite code rides along in the new account's metadata. Supabase's "Before User Created" hook
  // (hook_require_invite) checks it and uses it up; without a live code no account is made.
  const { error } = await supabase.auth.signInWithOtp({
    email, options: { shouldCreateUser: true, data: { invite_code: code }, emailRedirectTo: `${origin}/auth/callback` },
  })
  if (error) {
    const msg = error.code === 'over_email_send_rate_limit' ? 'Too many sign-in emails just now. Try again in a few minutes.'
      : error.code === 'signup_disabled' || error.code === 'otp_disabled' ? "Sign-ups aren't open yet. Check back soon."
      : /invite/i.test(error.message) ? error.message
      : "Couldn't sign you up. Check the invite code and try again."
    redirect(back(code, msg))
  }
  redirect('/signup?sent=1')
}

export default async function SignUp({ searchParams }: { searchParams: Promise<{ invite?: string; sent?: string; error?: string }> }) {
  const q = await searchParams
  return (
    <div className="panel form" style={{ margin: '40px auto' }}>
      <h1>Join BenchMark</h1>
      {q.sent ? (
        <p>Check your email for a link to finish signing up. Open it on this device.</p>
      ) : (
        <>
          <p className="small">BenchMark is in a small private beta. You need an invite code from someone already using it.</p>
          <form action={signUp} className="form">
            <label>Email<input name="email" type="email" required autoComplete="email" /></label>
            <label>Invite code<input name="code" required defaultValue={q.invite ?? ''} autoComplete="off" spellCheck={false}
              style={{ textTransform: 'uppercase' }} /></label>
            <label className="inline"><input type="checkbox" name="agree" required /> I&apos;ve read the <Link href="/privacy" target="_blank">privacy policy</Link></label>
            <SubmitButton pending="Sending…">Send my sign-up link</SubmitButton>
          </form>
        </>
      )}
      {q.error && <p className="error">{q.error}</p>}
      <p className="small muted">Already have an account? <Link href="/login">Sign in</Link></p>
    </div>
  )
}
