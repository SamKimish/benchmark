-- Custom tags: the loss and win reasons a user makes up, kept in their own table so renaming one
-- changes every game it is on. Games point at a custom tag by its id (as text) in `tags` / `win_tags`;
-- the auto tags the log parser assigns stay as their names, which the code owns.

create table if not exists public.custom_tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('loss', 'win')),
  name text not null check (char_length(btrim(name)) between 1 and 40),
  created_at timestamptz not null default now()
);
create unique index if not exists custom_tags_user_kind_name on public.custom_tags (user_id, kind, lower(name));

alter table public.custom_tags enable row level security;
drop policy if exists "own custom tags" on public.custom_tags;
create policy "own custom tags" on public.custom_tags for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- The parser's tags as of this migration (src/lib/tags.ts); anything else on a game is a custom tag.
create temporary table auto_tags (kind text, name text) on commit drop;
insert into auto_tags (kind, name)
select 'loss', unnest(array['Mulligan', 'Slow start', 'Line KO''d early', 'Support ex KO''d', 'Gave up first KO on ex', 'Item locked',
  'Retreat locked', 'Ability locked', 'Energy denied', 'Hand disrupted', 'Missed attacks', 'Decked out', 'Early concede', 'Outpaced'])
union all
select 'win', unnest(array['Fast setup', 'Budew open', 'Opp mulligan', 'Took first KO on ex', 'KO''d their support ex', 'Item locked them',
  'Ability locked them', 'Hammers hit', 'Energy denied them', 'Disrupted their hand', 'Opp decked out', 'Opp early concede', 'Outpaced them']);

-- one custom tag per name already typed on a game (names that differ only in case become one tag)
insert into public.custom_tags (user_id, kind, name)
select distinct on (user_id, kind, lower(t)) user_id, kind, t
from (
  select g.user_id, 'loss' as kind, t from public.games g, unnest(g.tags) t
  union all
  select g.user_id, 'win', t from public.games g, unnest(g.win_tags) t
) used
where not exists (select 1 from auto_tags a where a.kind = used.kind and a.name = used.t)
  and used.t !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'   -- already an id (a re-run)
order by user_id, kind, lower(t), t
on conflict do nothing;

-- and the games point at it
update public.games g set tags = array(
  select coalesce(c.id::text, t) from unnest(g.tags) with ordinality u(t, i)
  left join public.custom_tags c on c.user_id = g.user_id and c.kind = 'loss' and lower(c.name) = lower(t)
    and not exists (select 1 from auto_tags a where a.kind = 'loss' and a.name = t)
  order by i)
where exists (select 1 from unnest(g.tags) t where not exists (select 1 from auto_tags a where a.kind = 'loss' and a.name = t)
  and t !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');

update public.games g set win_tags = array(
  select coalesce(c.id::text, t) from unnest(g.win_tags) with ordinality u(t, i)
  left join public.custom_tags c on c.user_id = g.user_id and c.kind = 'win' and lower(c.name) = lower(t)
    and not exists (select 1 from auto_tags a where a.kind = 'win' and a.name = t)
  order by i)
where exists (select 1 from unnest(g.win_tags) t where not exists (select 1 from auto_tags a where a.kind = 'win' and a.name = t)
  and t !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');

-- Delete a custom tag: off every game first, then the tag itself.
create or replace function public.delete_custom_tag(tag uuid) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  update public.games set tags = array_remove(tags, tag::text), win_tags = array_remove(win_tags, tag::text)
  where user_id = (select auth.uid()) and (tag::text = any(tags) or tag::text = any(win_tags));
  delete from public.custom_tags where id = tag and user_id = (select auth.uid());
end $$;

-- Fold a custom tag into another tag of the same kind (a custom tag's id, or an auto tag's name):
-- every game with the old tag gets the other one, once, and the old tag goes.
create or replace function public.merge_custom_tag(tag uuid, into_ref text) returns void
language plpgsql security invoker set search_path = '' as $$
declare k text;
begin
  select kind into k from public.custom_tags where id = tag and user_id = (select auth.uid());
  if k is null then raise exception 'That tag no longer exists'; end if;
  if into_ref = tag::text then raise exception 'A tag can''t be merged into itself'; end if;
  if into_ref ~ '^[0-9a-f-]{36}$' and not exists (
    select 1 from public.custom_tags where id::text = into_ref and kind = k and user_id = (select auth.uid())
  ) then raise exception 'Pick a tag of the same kind to merge into'; end if;
  if k = 'loss' then
    update public.games set tags = case when into_ref = any(tags) then array_remove(tags, tag::text) else array_replace(tags, tag::text, into_ref) end
    where user_id = (select auth.uid()) and tag::text = any(tags);
  else
    update public.games set win_tags = case when into_ref = any(win_tags) then array_remove(win_tags, tag::text) else array_replace(win_tags, tag::text, into_ref) end
    where user_id = (select auth.uid()) and tag::text = any(win_tags);
  end if;
  delete from public.custom_tags where id = tag;
end $$;

grant execute on function public.delete_custom_tag(uuid) to authenticated;
grant execute on function public.merge_custom_tag(uuid, text) to authenticated;

-- How many games each tag is on, for ordering the pop-up's choices and for Settings.
create or replace view public.tag_usage with (security_invoker = true) as
  select 'loss'::text as kind, t as ref, count(*)::int as n from public.games, unnest(tags) t group by t
  union all
  select 'win', t, count(*)::int from public.games, unnest(win_tags) t group by t;
grant select on public.tag_usage to authenticated;
