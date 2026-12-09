begin;
select plan(8);

-- Fixtures: two users, one row per table owned by user A.
insert into auth.users (id, instance_id, aud, role, email)
values
  ('aaaaaaaa-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@example.test'),
  ('bbbbbbbb-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b@example.test');
-- Other accounts' rows (a dirty local database) would break the whole-table checks below; this is rolled back.
delete from auth.users where id <> 'aaaaaaaa-0000-4000-8000-000000000001' and id <> 'bbbbbbbb-0000-4000-8000-000000000002';

create function pg_temp.insert_sql(tbl text, uid text, rid uuid) returns text
language sql as $$
  select format(
    'insert into public.%I (id, user_id, created_hlc, updated_hlc, device_id%s) values (%L, %L, %L, %L, %L%s)',
    tbl, c.cols, case when tbl = 'user_settings' then uid::uuid else rid end, uid::uuid,
    '018f00000000-0000-device', '018f00000000-0000-device',
    'cccccccc-0000-4000-8000-000000000003', c.vals)
  from (values
    ('user_settings', '', ''),
    ('area', ', name, icon', ', ''Health'', ''heart'''),
    ('goal', ', name, type', ', ''Get fit'', ''total'''),
    ('habit', ', name, icon, color', ', ''Workout'', ''dumbbell'', ''clay'''),
    ('habit_schedule', ', habit_id, effective_from, rule', ', gen_random_uuid(), ''2026-12-01'', ''daily'''),
    ('habit_goal_link', ', habit_id, goal_id, linked_on', ', gen_random_uuid(), gen_random_uuid(), ''2026-12-01'''),
    ('checkin', ', habit_id, local_date, action', ', gen_random_uuid(), ''2026-12-06'', ''add'''),
    ('mood_checkin', ', local_date, mood', ', ''2026-12-06'', 3'),
    ('journal_entry', ', local_date, body', ', ''2026-12-06'', ''ciphertext'''),
    ('freeze_event', ', kind, local_date', ', ''earned'', ''2026-12-06'''),
    ('game_switch_event', ', intensity, changed_at', ', ''off'', now()'),
    ('task', ', title', ', ''Call the bank'''),
    ('project', ', name', ', ''Ship it'''),
    ('list_item', ', list, title', ', ''reading'', ''A book'''),
    ('activity_event', ', kind, local_date, ref_id', ', ''task_completed'', ''2026-12-06'', ''t1'''),
    ('push_subscription', ', endpoint, p256dh, auth, timezone', ', ''https://push.example.test/1'', ''k'', ''a'', ''Africa/Accra''')
  ) as c(tbl, cols, vals)
  where c.tbl = $1;
$$;

create function pg_temp.as_user(uid text) returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end;
$$;

create function pg_temp.as_anon() returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  set local role anon;
end;
$$;

create function pg_temp.owner_rows() returns void
language plpgsql as $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute pg_temp.insert_sql(t, 'aaaaaaaa-0000-4000-8000-000000000001', gen_random_uuid());
  end loop;
end;
$$;

select pg_temp.owner_rows();

-- 1. RLS is enabled on every table in public.
select is(
  (select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
  0,
  'row level security is enabled on every public table'
);

-- 2. There is a table for every entity.
select is(
  (select count(*)::int from pg_tables where schemaname = 'public'),
  16,
  'all 16 entity tables exist'
);

-- 3. anon has no access at all.
create function pg_temp.anon_denied() returns int
language plpgsql as $$
declare t text; denied int := 0;
begin
  perform pg_temp.as_anon();
  for t in select tablename from pg_tables where schemaname = 'public' loop
    begin
      execute format('select 1 from public.%I limit 1', t);
    exception when insufficient_privilege then denied := denied + 1;
    end;
  end loop;
  reset role;
  return denied;
end;
$$;
select is(pg_temp.anon_denied(), 16, 'anon cannot read any table');

-- 4. Owner sees their row in every table.
create function pg_temp.visible_rows(uid text) returns int
language plpgsql as $$
declare t text; n int; total int := 0;
begin
  perform pg_temp.as_user(uid);
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('select count(*) from public.%I', t) into n;
    total := total + n;
  end loop;
  reset role;
  return total;
end;
$$;
select is(pg_temp.visible_rows('aaaaaaaa-0000-4000-8000-000000000001'), 16, 'owner reads their own row in every table');

-- 5. Another user sees nothing.
select is(pg_temp.visible_rows('bbbbbbbb-0000-4000-8000-000000000002'), 0, 'another user reads no rows from any table');

-- 6. Another user can't update or delete the owner's rows (no row is touched).
create function pg_temp.foreign_writes() returns int
language plpgsql as $$
declare t text; n int; touched int := 0;
begin
  perform pg_temp.as_user('bbbbbbbb-0000-4000-8000-000000000002');
  for t in select tablename from pg_tables where schemaname = 'public' loop
    begin
      execute format('update public.%I set deleted_at = now()', t);
      get diagnostics n = row_count; touched := touched + n;
    exception when insufficient_privilege then null;
    end;
    begin
      execute format('delete from public.%I', t);
      get diagnostics n = row_count; touched := touched + n;
    exception when insufficient_privilege then null;
    end;
  end loop;
  reset role;
  return touched;
end;
$$;
select is(pg_temp.foreign_writes(), 0, 'another user cannot update or delete anyone elses rows');

-- 7. Another user can't insert a row owned by the owner.
create function pg_temp.spoofed_inserts() returns int
language plpgsql as $$
declare t text; blocked int := 0;
begin
  perform pg_temp.as_user('bbbbbbbb-0000-4000-8000-000000000002');
  for t in select tablename from pg_tables where schemaname = 'public' loop
    begin
      execute pg_temp.insert_sql(t, 'aaaaaaaa-0000-4000-8000-000000000001', gen_random_uuid());
    exception when insufficient_privilege or check_violation then blocked := blocked + 1;
    end;
  end loop;
  reset role;
  return blocked;
end;
$$;
select is(pg_temp.spoofed_inserts(), 16, 'another user cannot insert rows owned by someone else');

-- 8. Append-only tables accept no updates from their owner; editable tables do.
create function pg_temp.owner_updates() returns text
language plpgsql as $$
declare t text; n int; res text[] := '{}';
begin
  perform pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000001');
  for t in select tablename from pg_tables where schemaname = 'public' order by 1 loop
    begin
      execute format('update public.%I set deleted_at = now()', t);
      get diagnostics n = row_count;
      if n > 0 then res := res || t; end if;
    exception when insufficient_privilege then null;
    end;
  end loop;
  reset role;
  return array_to_string(res, ',');
end;
$$;
select is(
  pg_temp.owner_updates(),
  'area,goal,habit,habit_goal_link,journal_entry,list_item,project,push_subscription,task,user_settings',
  'only editable tables accept updates; append-only tables are insert-only'
);

select * from finish();
rollback;
