-- "That's wrong" on the parser's guesses: every auto tag a user takes off a game, and every guessed deck they
-- change, is kept here with how sure the parser said it was. It keeps a removed tag from coming back when the
-- game is analysed again, and it is the list of logs to look at when improving the parser:
--   select kind, guess, confidence, correction, count(*) from parser_feedback group by 1, 2, 3, 4 order by 5 desc;

create table if not exists public.parser_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  game_id uuid not null references public.games on delete cascade,
  kind text not null check (kind in ('loss_tag', 'win_tag', 'opp_deck')),
  guess text,                 -- what the parser said: the tag, or the deck key
  confidence text check (confidence in ('high', 'medium', 'low')),
  correction text,            -- what the user changed it to; null when they only took it off
  parser_version int not null,
  created_at timestamptz not null default now()
);
create index if not exists parser_feedback_game on public.parser_feedback (game_id);

alter table public.parser_feedback enable row level security;
drop policy if exists "own parser feedback" on public.parser_feedback;
create policy "own parser feedback" on public.parser_feedback for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
