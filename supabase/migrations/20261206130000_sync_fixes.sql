-- Sync fixes for M3.
--
-- 1. merge_mutable: when both sides are deleted and the incoming deleted_at stamp is newer, the
--    incoming deleted_at value (and updated_hlc / device_id) now win, so concurrent deletes of one
--    row converge on every copy. Before, only field_hlc.deleted_at moved.
-- 2. push_append_only: inserts append-only rows with exactly `insert ... on conflict do nothing`
--    (no conflict target). PostgREST's upsert always names the primary key as the target, so a
--    second device's activity_event with the same (user, kind, ref_id) under another id raised a
--    unique violation. SECURITY INVOKER: row-level security and grants still decide what lands.
--    It answers with the ids it did not store and the server does not hold under that id: the
--    client drops those local duplicates.
-- 3. pull_changes also returns the server's time (see the end of the file).

create or replace function private.merge_mutable() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  maps text[] := string_to_array(coalesce(tg_argv[0], ''), ',');
  grp text;
  members text[];
  leader jsonb := '{}';
  o jsonb := to_jsonb(old);
  n jsonb := to_jsonb(new);
  ofh jsonb := old.field_hlc;
  nfh jsonb := new.field_hlc;
  res jsonb := to_jsonb(old);
  rfh jsonb;
  k text;
  sub text;
  stamp text;
  merged jsonb;
  envelope text[] := array['id','user_id','created_hlc','updated_hlc','device_id','deleted_at','server_updated_at','field_hlc'];
  newer boolean := new.updated_hlc > old.updated_hlc;
  changed boolean := false;
begin
  if new.id <> old.id or new.user_id <> old.user_id then
    raise exception 'id and user_id cannot change' using errcode = '23514';
  end if;
  if not private.valid_field_hlc(nfh) then
    raise exception 'field_hlc holds an invalid or future stamp' using errcode = '23514';
  end if;

  for grp in select unnest(string_to_array(coalesce(tg_argv[1], ''), ';')) loop
    members := string_to_array(grp, '+');
    for i in 1 .. cardinality(members) loop
      leader := leader || jsonb_build_object(members[i], members[1]);
    end loop;
  end loop;

  select coalesce(jsonb_object_agg(key, top), '{}') into rfh
  from (
    select key, max(value collate "C") as top
    from (select * from jsonb_each_text(ofh) union all select * from jsonb_each_text(nfh)) s
    group by key
  ) m;

  for k in select jsonb_object_keys(n) loop
    continue when k = any(envelope) or k = any(maps);
    stamp := coalesce(leader ->> k, k);
    if coalesce(nfh ->> stamp, '') > coalesce(ofh ->> stamp, '') collate "C" then
      res := jsonb_set(res, array[k], n -> k);
      changed := true;
    end if;
  end loop;

  foreach k in array maps loop
    continue when k = '';
    merged := coalesce(o -> k, '{}');
    for sub in select jsonb_object_keys(coalesce(n -> k, '{}')) loop
      if coalesce(nfh ->> (k || '.' || sub), '') > coalesce(ofh ->> (k || '.' || sub), '') collate "C" then
        merged := jsonb_set(merged, array[sub], (n -> k) -> sub);
        changed := true;
      end if;
    end loop;
    res := jsonb_set(res, array[k], merged);
  end loop;

  if old.deleted_at is null then
    if new.deleted_at is not null
      and coalesce(nfh ->> 'deleted_at', '') > coalesce(ofh ->> 'deleted_at', '') collate "C" then
      res := jsonb_set(res, '{deleted_at}', n -> 'deleted_at');
      changed := true;
    end if;
  elsif coalesce(nfh ->> 'deleted_at', '') > coalesce(ofh ->> 'deleted_at', '') collate "C" then
    -- A restore (null) or a later delete of an already deleted row: the newer stamp's value wins,
    -- so two devices that deleted the same row end on the same deleted_at.
    res := jsonb_set(res, '{deleted_at}', coalesce(n -> 'deleted_at', 'null'::jsonb));
    changed := true;
  end if;

  res := res || jsonb_build_object(
    'updated_hlc', case when changed and newer then new.updated_hlc else old.updated_hlc end,
    'device_id', case when changed and newer then new.device_id else old.device_id end,
    'field_hlc', rfh
  );
  new := jsonb_populate_record(old, res);
  return new;
end;
$$;

create function public.push_append_only(tbl text, rows jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  dropped jsonb;
begin
  if tbl is null or tbl <> all (array['habit_schedule','checkin','mood_checkin','freeze_event','game_switch_event','activity_event']) then
    raise exception 'not an append-only table' using errcode = '22023';
  end if;
  if rows is null or jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) > 1000 then
    raise exception 'rows must be an array of at most 1000' using errcode = '22023';
  end if;
  execute format(
    'insert into public.%1$I select * from jsonb_populate_recordset(null::public.%1$I, $1) on conflict do nothing', tbl
  ) using rows;
  execute format(
    'select coalesce(jsonb_agg(x.id), ''[]''::jsonb) from jsonb_populate_recordset(null::public.%1$I, $1) x where not exists (select 1 from public.%1$I t where t.id = x.id)', tbl
  ) into dropped using rows;
  return jsonb_build_object('dropped', dropped);
end;
$$;

revoke execute on function public.push_append_only(text, jsonb) from public, anon;
grant execute on function public.push_append_only(text, jsonb) to authenticated;

-- 3. pull_changes also says what time the server thinks it is, so a device with a wrong clock can
--    work out the server's time (for the 30-day purge and "days left"). The answer is now
--    {"now": ..., "rows": [...]} instead of a bare list. Rewritten here, not in the file above,
--    because that one is already part of the history.
create or replace function public.pull_changes(after_ts timestamptz, after_id uuid, max_rows integer default 500)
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
  select jsonb_build_object(
    'now', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    'rows', coalesce(jsonb_agg(jsonb_build_object(
      't', p.t,
      'ts', to_char(p.ts at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
      'r', j.r) order by p.ts, p.id), '[]'::jsonb))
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

