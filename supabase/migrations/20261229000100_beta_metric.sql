-- The beta's one number: games pasted per active user per week.
--
-- "Pasted" = saved through Paste game or Upload (source 'upload'), counted in the UK week it was saved, so a
-- Training Court import doesn't count. "Active" = pasted at least one game that week. Only admins can read it,
-- because it counts across every account (counts only: no emails, names or games).

create table if not exists public.admins (
  user_id uuid primary key references auth.users on delete cascade
);
alter table public.admins enable row level security;
drop policy if exists "see own admin row" on public.admins;
create policy "see own admin row" on public.admins for select to authenticated using (user_id = (select auth.uid()));

-- Sam, who runs the beta (a no-op on any other Supabase project)
insert into public.admins (user_id)
select id from auth.users where id = 'bfe27dc8-bf18-4e28-8140-d14497cf62cb'
on conflict do nothing;

create or replace function public.beta_weekly_metric(weeks int default 12)
returns table (week_start date, active_users int, games_pasted int, per_active_user numeric, signed_up int)
language plpgsql security definer set search_path = '' stable as $$
begin
  if not exists (select 1 from public.admins a where a.user_id = (select auth.uid())) then
    raise exception 'Only admins can see the beta numbers';
  end if;
  return query
  with w as (
    select generate_series(
      date_trunc('week', (now() at time zone 'Europe/London'))::date - 7 * (greatest(weeks, 1) - 1),
      date_trunc('week', (now() at time zone 'Europe/London'))::date,
      interval '1 week')::date as week_start
  ), pastes as (
    select date_trunc('week', g.created_at at time zone 'Europe/London')::date as week_start, g.user_id, count(*)::int as n
    from public.games g
    where g.source = 'upload'
      and g.created_at >= ((select min(w.week_start) from w)::timestamp at time zone 'Europe/London')
    group by 1, 2
  )
  select w.week_start,
    coalesce(count(p.user_id), 0)::int,
    coalesce(sum(p.n), 0)::int,
    case when count(p.user_id) > 0 then round(sum(p.n)::numeric / count(p.user_id), 1) else 0 end,
    (select count(*)::int from auth.users u where u.created_at < ((w.week_start + 7)::timestamp at time zone 'Europe/London'))
  from w left join pastes p on p.week_start = w.week_start
  group by w.week_start
  order by w.week_start desc;
end $$;
revoke all on function public.beta_weekly_metric(int) from public;
grant execute on function public.beta_weekly_metric(int) to authenticated;
