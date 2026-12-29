import Link from 'next/link'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { supabaseServer } from '@/lib/supabase/server'
import { allow, clientIp, emailKey, LIMITS } from '@/lib/rate-limit'
import SubmitButton from '@/components/SubmitButton'
import InviteCards from '@/components/InviteCards'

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
    <div className="auth-mat">
      <p className="zone-label">Private beta</p>
      <h1 className="auth-title">Take a seat at the table</h1>
      {q.error && <p className="auth-error" role="alert">{q.error}</p>}
      {q.sent ? (
        <div className="auth-sent" role="status">
          <span className="auth-sent-card" aria-hidden><span className="prize-ball" /></span>
          <p>Check your email for a link to finish signing up. Open it on this device.</p>
        </div>
      ) : (
        <>
          <p className="auth-lede">Ask a player who&apos;s already in for an invite code, then deal it in below.</p>
          <form action={signUp} className="auth-form">
            <div className="zone">
              <label className="zone-label" htmlFor="invite-code">Prizes · invite code</label>
              <InviteCards defaultValue={q.invite ?? ''} />
              <p className="zone-note" id="invite-help">Each card flips face up as you type.</p>
            </div>
            <div className="zone">
              <label className="zone-label" htmlFor="email">Active · your email</label>
              <input id="email" name="email" type="email" required autoComplete="email" placeholder="you@example.com" />
            </div>
            <label className="auth-check"><input type="checkbox" name="agree" required /><span>I&apos;ve read the <Link href="/privacy" target="_blank">privacy policy</Link></span></label>
            <SubmitButton pending="Sending…" className="auth-submit">Send my sign-up link</SubmitButton>
          </form>
        </>
      )}
      <p className="auth-foot">Already playing? <Link href="/login">Sign in</Link></p>
    </div>
  )
}
