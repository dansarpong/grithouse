-- A goal's dates stay inside a sane range (a far-past or five-digit year made clients walk millions
-- of days). No ends >= starts clause: one device moving the start later and another the end earlier
-- merge per field into an inverted pair, which must be accepted so the devices converge. And the daily purge also removes links whose goal or habit is gone.
alter table public.goal
  add constraint goal_dates_range check (
    (starts_on is null or starts_on between date '2000-01-01' and date '9999-12-31')
    and (ends_on is null or ends_on between date '2000-01-01' and date '9999-12-31')
  ) not valid;

create or replace function private.purge_tombstones() returns integer
language plpgsql
set search_path = ''
as $$
declare
  cutoff timestamptz := now() - interval '30 days';
  total integer := 0;
  n integer;
  t text;
begin
  with gone as (
    delete from public.habit where deleted_at is not null and server_updated_at < cutoff
    returning id, user_id
  ),
  sched as (
    delete from public.habit_schedule x using gone g where x.habit_id = g.id and x.user_id = g.user_id returning 1
  ),
  ticks as (
    delete from public.checkin x using gone g where x.habit_id = g.id and x.user_id = g.user_id returning 1
  )
  select (select count(*) from gone) + (select count(*) from sched) + (select count(*) from ticks) into n;
  total := total + n;

  foreach t in array array['user_settings', 'area', 'goal', 'habit_goal_link', 'journal_entry', 'task', 'project', 'list_item', 'push_subscription'] loop
    execute format(
      'delete from public.%I where deleted_at is not null and server_updated_at < $1', t
    ) using cutoff;
    get diagnostics n = row_count;
    total := total + n;
  end loop;

  -- A link whose goal or habit was purged. Links arrive out of order, so only one left alone for a day.
  delete from public.habit_goal_link l
  where l.server_updated_at < now() - interval '1 day'
    and (
      not exists (select 1 from public.goal g where g.id = l.goal_id and g.user_id = l.user_id)
      or not exists (select 1 from public.habit h where h.id = l.habit_id and h.user_id = l.user_id)
    );
  get diagnostics n = row_count;
  total := total + n;
  return total;
end;
$$;
