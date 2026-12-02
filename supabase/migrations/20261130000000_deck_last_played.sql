-- When each deck was last played, for ordering the deck filter on Matches in one query rather than one per deck.
-- security_invoker: the view runs as the caller, so the "own games" policy still applies.
create or replace view public.deck_last_played with (security_invoker = true) as
  select deck_id, max(played_at) as last_played
  from public.games
  where deck_id is not null
  group by deck_id;

grant select on public.deck_last_played to authenticated;

-- covers "this deck's games, newest first" (the deck filter and the view above)
create index if not exists games_deck_played on public.games (deck_id, played_at desc);
