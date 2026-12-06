-- One request reads what changed on every table: the pull side of sync.
--
-- Rows are ordered by (server_updated_at, id), which pages without skipping rows stamped in the
-- same instant. server_updated_at is now(), the time the writing transaction began, so a row can
-- commit after a later-stamped row was already read: the client therefore starts every pull a
-- couple of minutes before its stored position and merges rows idempotently.
-- Each table contributes at most n (table, id, time) keys, the n smallest overall are kept, and
-- only those rows are turned into JSON.
-- SECURITY INVOKER: row-level security still limits each branch to the caller's own rows; the
-- explicit user_id filter lets the planner use the (user_id, server_updated_at) indexes.
create function public.pull_changes(after_ts timestamptz, after_id uuid, max_rows integer default 500)
returns jsonb
language plpgsql stable
security invoker
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  n integer := least(greatest(coalesce(max_rows, 500), 1), 1000);
  result jsonb;
begin
  if me is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
      't', p.t,
      'ts', to_char(p.ts at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
      'r', j.r) order by p.ts, p.id), '[]'::jsonb)
  into result
  from (
    select * from (
    (select 'user_settings'::text as t, x.id, x.server_updated_at as ts
     from public.user_settings x
     where x.user_id = me and (x.server_updated_at > after_ts or (x.server_updated_at = after_ts and x.id > after_id))
     order by x.server_updated_at, x.id limit n)
    union all
    (select 'area'::text as t, x.id, x.server_updated_at as ts
     from public.area x
     where x.user_id = me and (x.server_updated_at > after_ts or (x.server_updated_at = after_ts and x.id > after_id))
     order by x.server_updated_at, x.id limit n)
    union all
    (select 'goal'::text as t, x.id, x.server_updated_at as ts
     from public.goal x
     where x.user_id = me and (x.server_updated_at > after_ts or (x.server_updated_at = after_ts and x.id > after_id))
     order by x.server_updated_at, x.id limit n)
    union all
    (select 'habit'::text as t, x.id, x.server_updated_at as ts
     from public.habit x
     where x.user_id = me and (x.server_updated_at > after_ts or (x.server_updated_at = after_ts and x.id > after_id))
     order by x.server_updated_at, x.id limit n)
    union all
    (select 'habit_schedule'::text as t, x.id, x.server_updated_at as ts
     from public.habit_schedule x
     where x.user_id = me and (x.server_updated_at > after_ts or (x.server_updated_at = after_ts and x.id > after_id))
     order by x.server_updated_at, x.id limit n)
    union all
    (select 'habit_goal_link'::text as t, x.id, x.server_updated_at as ts
     from public.habit_goal_link x
     where x.user_id = me and (x.server_updated_at > after_ts or (x.server_updated_at = after_ts and x.id > after_id))
     order by x.server_updated_at, x.id limit n)
    union all
    (select 'checkin'::text as t, x.id, x.server_updated_at as ts
     from public.checkin x
     where x.user_id = me and (x.server_updated_at > after_ts or (x.server_updated_at = after_ts and x.id > after_id))
     order by x.server_updated_at, x.id limit n)
    union all
    (select 'mood_checkin'::text as t, x.id, x.server_updated_at as ts
     from public.mood_checkin x
     where x.user_id = me and (x.server_updated_at > after_ts or (x.server_updated_at = after_ts and x.id > after_id))
     order by x.server_updated_at, x.id limit n)
    union all
    (select 'journal_entry'::text as t, x.id, x.server_updated_at as ts
     from public.journal_entry x
     where x.user_id = me and (x.server_updated_at > after_ts or (x.server_updated_at = after_ts and x.id > after_id))
     order by x.server_updated_at, x.id limit n)
    union all
    (select 'freeze_event'::text as t, x.id, x.server_updated_at as ts
     from public.freeze_event x
     where x.user_id = me and (x.server_updated_at > after_ts or (x.server_updated_at = after_ts and x.id > after_id))
     order by x.server_updated_at, x.id limit n)
    union all
    (select 'game_switch_event'::text as t, x.id, x.server_updated_at as ts
     from public.game_switch_event x
     where x.user_id = me and (x.server_updated_at > after_ts or (x.server_updated_at = after_ts and x.id > after_id))
     order by x.server_updated_at, x.id limit n)
    union all
    (select 'activity_event'::text as t, x.id, x.server_updated_at as ts
     from public.activity_event x
     where x.user_id = me and (x.server_updated_at > after_ts or (x.server_updated_at = after_ts and x.id > after_id))
     order by x.server_updated_at, x.id limit n)
    union all
    (select 'push_subscription'::text as t, x.id, x.server_updated_at as ts
     from public.push_subscription x
     where x.user_id = me and (x.server_updated_at > after_ts or (x.server_updated_at = after_ts and x.id > after_id))
     order by x.server_updated_at, x.id limit n)
    union all
    (select 'task'::text as t, x.id, x.server_updated_at as ts
     from public.task x
     where x.user_id = me and (x.server_updated_at > after_ts or (x.server_updated_at = after_ts and x.id > after_id))
     order by x.server_updated_at, x.id limit n)
    union all
    (select 'project'::text as t, x.id, x.server_updated_at as ts
     from public.project x
     where x.user_id = me and (x.server_updated_at > after_ts or (x.server_updated_at = after_ts and x.id > after_id))
     order by x.server_updated_at, x.id limit n)
    union all
    (select 'list_item'::text as t, x.id, x.server_updated_at as ts
     from public.list_item x
     where x.user_id = me and (x.server_updated_at > after_ts or (x.server_updated_at = after_ts and x.id > after_id))
     order by x.server_updated_at, x.id limit n)
    ) u order by ts, id limit n
  ) p
  cross join lateral (
      select to_jsonb(x) - 'server_updated_at' as r from public.user_settings x where p.t = 'user_settings' and x.id = p.id and x.user_id = me
      union all
      select to_jsonb(x) - 'server_updated_at' as r from public.area x where p.t = 'area' and x.id = p.id and x.user_id = me
      union all
      select to_jsonb(x) - 'server_updated_at' as r from public.goal x where p.t = 'goal' and x.id = p.id and x.user_id = me
      union all
      select to_jsonb(x) - 'server_updated_at' as r from public.habit x where p.t = 'habit' and x.id = p.id and x.user_id = me
      union all
      select to_jsonb(x) - 'server_updated_at' as r from public.habit_schedule x where p.t = 'habit_schedule' and x.id = p.id and x.user_id = me
      union all
      select to_jsonb(x) - 'server_updated_at' as r from public.habit_goal_link x where p.t = 'habit_goal_link' and x.id = p.id and x.user_id = me
      union all
      select to_jsonb(x) - 'server_updated_at' as r from public.checkin x where p.t = 'checkin' and x.id = p.id and x.user_id = me
      union all
      select to_jsonb(x) - 'server_updated_at' as r from public.mood_checkin x where p.t = 'mood_checkin' and x.id = p.id and x.user_id = me
      union all
      select to_jsonb(x) - 'server_updated_at' as r from public.journal_entry x where p.t = 'journal_entry' and x.id = p.id and x.user_id = me
      union all
      select to_jsonb(x) - 'server_updated_at' as r from public.freeze_event x where p.t = 'freeze_event' and x.id = p.id and x.user_id = me
      union all
      select to_jsonb(x) - 'server_updated_at' as r from public.game_switch_event x where p.t = 'game_switch_event' and x.id = p.id and x.user_id = me
      union all
      select to_jsonb(x) - 'server_updated_at' as r from public.activity_event x where p.t = 'activity_event' and x.id = p.id and x.user_id = me
      union all
      select to_jsonb(x) - 'server_updated_at' as r from public.push_subscription x where p.t = 'push_subscription' and x.id = p.id and x.user_id = me
      union all
      select to_jsonb(x) - 'server_updated_at' as r from public.task x where p.t = 'task' and x.id = p.id and x.user_id = me
      union all
      select to_jsonb(x) - 'server_updated_at' as r from public.project x where p.t = 'project' and x.id = p.id and x.user_id = me
      union all
      select to_jsonb(x) - 'server_updated_at' as r from public.list_item x where p.t = 'list_item' and x.id = p.id and x.user_id = me
  ) j;
  return result;
end;
$$;

revoke execute on function public.pull_changes(timestamptz, uuid, integer) from public, anon;
grant execute on function public.pull_changes(timestamptz, uuid, integer) to authenticated;
