-- Share links: a read-only page for one game, at /s/<token>, that anyone with the link can open.
--
-- What a link exposes is a snapshot the sharer's server action builds when the link is made: the game's log and
-- stats with the opponent's TCG Live name replaced by "Opponent" (unless the sharer turns names on), the result,
-- both decks' archetypes, the sharer's deck name and list, and the game's loss and win reasons. Not the notes, not
-- any other game, and not who the sharer is beyond the name in their own log. Nothing is shared until the user
-- presses Share; deleting the link (or the game) takes the page down.

create table if not exists public.game_shares (
  token text primary key check (char_length(token) >= 20),
  game_id uuid not null unique references public.games on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  show_opponent boolean not null default false,
  snapshot jsonb not null,
  views int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.game_shares enable row level security;
drop policy if exists "own shares" on public.game_shares;
-- a user can only share their own games (foreign keys skip RLS, so the game's owner is checked here)
create policy "own shares" on public.game_shares for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
    and exists (select 1 from public.games g where g.id = game_id and g.user_id = (select auth.uid())));

-- The one public read path: a snapshot by its exact token. There is no way to list shares, and the
-- function returns nothing but the snapshot and when it was made.
create or replace function public.shared_game(share_token text) returns jsonb
language sql security definer set search_path = '' stable as $$
  select jsonb_build_object('snapshot', s.snapshot, 'created_at', s.created_at)
  from public.game_shares s where s.token = share_token
$$;
revoke all on function public.shared_game(text) from public;
grant execute on function public.shared_game(text) to anon, authenticated;

-- Count a view (called by the share page; a no-op for an unknown token).
create or replace function public.count_share_view(share_token text) returns void
language sql security definer set search_path = '' as $$
  update public.game_shares set views = views + 1 where token = share_token
$$;
revoke all on function public.count_share_view(text) from public;
grant execute on function public.count_share_view(text) to anon, authenticated;
