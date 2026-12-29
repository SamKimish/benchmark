'use server'
import { randomInt } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { requireUser } from '@/lib/supabase/server'

/** Turn "hide opponents' names" on or off. Kept on the account, so it follows the user to every device. */
export async function setHideOpponentNames(form: FormData) {
  const { supabase } = await requireUser()
  const hide = form.get('hide') === 'on'
  const { error } = await supabase.auth.updateUser({ data: { hide_opponent_names: hide } })
  if (error) redirect(`/settings?error=${encodeURIComponent(error.message)}#privacy`)
  // the setting is read from the session token, so a fresh one is fetched straight away
  await supabase.auth.refreshSession()
  revalidatePath('/', 'layout')
  redirect('/settings?privacy=1#privacy')
}

/** "Delete my account": the account and every deck, game, tournament and tag in it. */
export async function deleteAccount(form: FormData) {
  const { supabase, user } = await requireUser()
  if (String(form.get('confirm') ?? '').trim().toLowerCase() !== user.email.toLowerCase()) {
    redirect('/settings?error=Type+your+email+exactly+to+delete+your+account#delete')
  }
  const { error } = await supabase.rpc('delete_my_account')
  if (error) redirect(`/settings?error=${encodeURIComponent(`Couldn't delete your account: ${error.message}`)}#delete`)
  await supabase.auth.signOut({ scope: 'local' })
  redirect('/login?error=Your+account+and+all+of+its+games+have+been+deleted.')
}

// no 0/O or 1/I, so a code read out loud or typed from a screenshot comes out right
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const newCode = () => Array.from({ length: 8 }, (_, i) => (i === 4 ? '-' : '') + ALPHABET[randomInt(ALPHABET.length)]).join('')

export async function createInvite(form: FormData) {
  const { supabase } = await requireUser()
  const uses = Math.min(1000, Math.max(1, Number(form.get('uses')) || 1))
  const days = Number(form.get('days')) || 0
  const { error } = await supabase.from('invite_codes').insert({
    code: newCode(), max_uses: uses, note: String(form.get('note') ?? '').trim().slice(0, 200) || null,
    expires_at: days > 0 ? new Date(Date.now() + Math.min(days, 365) * 86400e3).toISOString() : null,
  })
  if (error) redirect(`/settings?error=${encodeURIComponent(error.message)}#invites`)
  revalidatePath('/settings')
  redirect('/settings#invites')
}

export async function revokeInvite(form: FormData) {
  const { supabase } = await requireUser()
  await supabase.from('invite_codes').update({ revoked: true }).eq('code', String(form.get('code') ?? ''))
  revalidatePath('/settings')
  redirect('/settings#invites')
}
