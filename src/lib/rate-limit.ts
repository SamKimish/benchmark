import { createHash } from 'node:crypto'
import { headers } from 'next/headers'
import type { SupabaseClient } from '@supabase/supabase-js'

/** The visitor's IP as Vercel reports it (the first x-forwarded-for entry is the client). */
export async function clientIp(): Promise<string> {
  const h = await headers()
  return h.get('x-real-ip') ?? h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
}

/** An email as a rate-limit key, hashed so the limits table never holds addresses. */
export const emailKey = (email: string) => createHash('sha256').update(email.trim().toLowerCase()).digest('hex').slice(0, 32)

export interface Limit { bucket: string; max: number; windowSecs: number }

/**
 * Count one try (or `cost` tries) against a limit and say whether it's allowed. With a subject, the
 * limit is for someone signed out (an IP or an email) and needs RATE_LIMIT_SECRET; without one, it's the
 * signed-in user's own. If the limit can't be checked (the database function isn't there yet, or the
 * secret isn't set), it lets the request through rather than lock everyone out.
 */
export async function allow(supabase: SupabaseClient, limit: Limit, opts: { subject?: string; cost?: number } = {}): Promise<boolean> {
  const secret = process.env.RATE_LIMIT_SECRET
  if (opts.subject && !secret) return true
  const { data, error } = await supabase.rpc('rate_limit', {
    p_bucket: limit.bucket, p_max: limit.max, p_window: limit.windowSecs, p_cost: Math.max(1, Math.min(10000, opts.cost ?? 1)),
    ...(opts.subject ? { p_subject: opts.subject, p_secret: secret } : {}),
  })
  if (error) {
    console.warn(`rate limit ${limit.bucket} not checked: ${error.message}`)
    return true
  }
  return data !== false
}

export const LIMITS = {
  /** sign-in or sign-up tries from one IP */
  authIp: { bucket: 'auth-ip', max: 30, windowSecs: 15 * 60 },
  /** sign-in links or password tries for one email */
  authEmail: { bucket: 'auth-email', max: 6, windowSecs: 15 * 60 },
  /** games saved by one user in an hour (a whole Training Court export is about 1,100) */
  upload: { bucket: 'upload', max: 5000, windowSecs: 60 * 60 },
} satisfies Record<string, Limit>
