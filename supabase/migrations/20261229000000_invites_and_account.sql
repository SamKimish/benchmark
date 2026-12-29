-- Opening Benchmark to other players: invite-only sign-up, rate limits, and deleting your own account.
-- All additive. Nothing changes for existing accounts until the "Before User Created" auth hook is switched
-- on in the dashboard (Authentication > Auth Hooks), and that hook only runs when a new account is made.

-- Who can make invite codes. The first account made (the site owner's) starts as the only admin.
create table if not exists public.admins (
  user_id uuid primary key references auth.users on delete cascade
);
alter table public.admins enable row level security;
create policy "see your own admin row" on public.admins for select to authenticated
  using (user_id = (select auth.uid()));
insert into public.admins (user_id) select id from auth.users order by created_at limit 1 on conflict do nothing;

create table if not exists public.invite_codes (
  code text primary key check (code ~ '^[A-Z0-9-]{6,40}$'),
  created_by uuid default auth.uid() references auth.users on delete set null,
  note text check (char_length(note) <= 200),
  max_uses int not null default 1 check (max_uses between 1 and 1000),
  uses int not null default 0,
  expires_at timestamptz,
  revoked boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.invite_codes enable row level security;
create policy "admins manage invite codes" on public.invite_codes for all to authenticated
  using (exists (select 1 from public.admins a where a.user_id = (select auth.uid())))
  with check (exists (select 1 from public.admins a where a.user_id = (select auth.uid())));

-- Which address used which code, so the owner can see who joined. Removed when that account is deleted.
create table if not exists public.invite_redemptions (
  code text not null references public.invite_codes on delete cascade,
  email text not null,
  redeemed_at timestamptz not null default now()
);
create index if not exists invite_redemptions_code on public.invite_redemptions (code);
alter table public.invite_redemptions enable row level security;
create policy "admins see redemptions" on public.invite_redemptions for select to authenticated
  using (exists (select 1 from public.admins a where a.user_id = (select auth.uid())));

-- The "Before User Created" auth hook: a new account needs a live invite code in its sign-up metadata.
-- This covers every way of making an account (magic link, password sign-up, a direct call to the Auth API).
create or replace function public.hook_require_invite(event jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c text := upper(trim(coalesce(event->'user'->'user_metadata'->>'invite_code', '')));
  ok boolean;
begin
  update public.invite_codes set uses = uses + 1
   where code = c and not revoked and uses < max_uses and (expires_at is null or expires_at > now())
  returning true into ok;
  if ok is null then
    return jsonb_build_object('error', jsonb_build_object('http_code', 403,
      'message', 'That invite code isn''t valid, or it has been used up.'));
  end if;
  insert into public.invite_redemptions (code, email) values (c, lower(coalesce(event->'user'->>'email', '')));
  return '{}'::jsonb;
end $$;
revoke execute on function public.hook_require_invite(jsonb) from public, anon, authenticated;
grant execute on function public.hook_require_invite(jsonb) to supabase_auth_admin;

-- Rate limits, counted in fixed windows. Kept out of the API: only the functions below touch them.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table if not exists private.rate_hits (
  bucket text not null,
  subject text not null,
  window_start timestamptz not null,
  hits int not null,
  primary key (bucket, subject, window_start)
);
-- The site's server holds this value (RATE_LIMIT_SECRET), so only it can count hits for someone signed out
-- (by IP or email). Without it, anyone could use up another person's sign-in attempts.
create table if not exists private.app_secrets (name text primary key, value text not null);
insert into private.app_secrets (name, value) values ('rate_limit', encode(extensions.gen_random_bytes(24), 'hex'))
  on conflict do nothing;

/**
 * Count `p_cost` hits against a limit of `p_max` per `p_window` seconds, and say whether this call is
 * still inside it. With no subject the limit is the signed-in user's own; a subject (an IP or email hash)
 * needs the server's secret.
 */
create or replace function public.rate_limit(p_bucket text, p_max int, p_window int, p_cost int default 1,
  p_subject text default null, p_secret text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  s text;
  w timestamptz;
  n int;
begin
  if p_window not between 1 and 86400 or p_cost not between 1 and 10000 or char_length(p_bucket) > 40 then
    raise exception 'bad rate limit' using errcode = '22023';
  end if;
  if p_subject is null then
    s := (select auth.uid())::text;
    if s is null then return false; end if;
    s := 'user:' || s;
  else
    if p_secret is null or not exists (select 1 from private.app_secrets where name = 'rate_limit' and value = p_secret) then
      raise exception 'not allowed' using errcode = '42501';
    end if;
    s := left(p_subject, 200);
  end if;
  w := to_timestamp(floor(extract(epoch from now()) / p_window) * p_window);
  insert into private.rate_hits as r (bucket, subject, window_start, hits) values (p_bucket, s, w, p_cost)
    on conflict (bucket, subject, window_start) do update set hits = r.hits + excluded.hits
    returning r.hits into n;
  if random() < 0.02 then
    delete from private.rate_hits where window_start < now() - interval '1 day';
  end if;
  return n <= p_max;
end $$;
revoke execute on function public.rate_limit(text, int, int, int, text, text) from public;
grant execute on function public.rate_limit(text, int, int, int, text, text) to anon, authenticated;

-- "Delete my account" in Settings. Decks, games, tournaments and tags go with it (on delete cascade).
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  em text;
begin
  if me is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select email into em from auth.users where id = me;
  delete from public.invite_redemptions where email = lower(em);
  delete from auth.users where id = me;
end $$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
