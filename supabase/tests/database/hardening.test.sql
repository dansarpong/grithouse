begin;
select plan(22);

insert into auth.users (id, instance_id, aud, role, email)
values
  ('aaaaaaaa-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@example.test'),
  ('bbbbbbbb-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b@example.test');

create function pg_temp.as_owner() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);
  set local role authenticated;
end;
$$;

insert into public.area (id, user_id, created_hlc, updated_hlc, device_id, name, icon)
values ('44444444-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001',
  '018f00000000-0000-a', '018f00000000-0000-a', gen_random_uuid(), 'Health', 'heart');

-- Grants
select is(
  (select count(*)::int from information_schema.role_table_grants
    where table_schema = 'public' and grantee in ('anon', 'authenticated') and privilege_type in ('TRUNCATE', 'DELETE', 'REFERENCES', 'TRIGGER')),
  0, 'no TRUNCATE, DELETE, REFERENCES or TRIGGER privilege for anon or authenticated');
select is(
  (select count(*)::int from information_schema.role_table_grants
    where table_schema = 'public' and grantee = 'anon'),
  0, 'anon has no table privilege at all');
select is(
  (select count(*)::int from information_schema.role_table_grants
    where table_schema = 'public' and grantee = 'authenticated' and privilege_type = 'UPDATE'
      and table_name in ('habit_schedule','checkin','mood_checkin','freeze_event','game_switch_event','activity_event')),
  0, 'append-only tables have no UPDATE grant');

create table public.zz_future (id int);
select is(
  has_table_privilege('authenticated', 'public.zz_future', 'select') or has_table_privilege('anon', 'public.zz_future', 'select'),
  false, 'a table added later is closed by default');
select is(
  has_function_privilege('authenticated', 'private.merge_mutable()', 'execute')
    or has_function_privilege('anon', 'private.touch_server_updated_at()', 'execute')
    or has_function_privilege('authenticated', 'private.purge_tombstones()', 'execute'),
  false, 'trigger and purge functions cannot be executed by clients');
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname not in ('pull_changes', 'push_append_only', 'claim_reminder', 'drop_subscription')
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')),
  0, 'the API-exposed public schema holds no functions of ours besides pull_changes, push_append_only and the scheduler''s two');
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('pull_changes', 'push_append_only')
      and p.prosecdef = false and p.proconfig = array['search_path=""']
      and has_function_privilege('authenticated', p.oid, 'execute')
      and not has_function_privilege('anon', p.oid, 'execute')),
  2, 'pull_changes and push_append_only are SECURITY INVOKER with an empty search_path, for authenticated only');
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('claim_reminder', 'drop_subscription')
      and p.prosecdef = false and p.proconfig = array['search_path=""']
      and has_function_privilege('service_role', p.oid, 'execute')
      and not has_function_privilege('authenticated', p.oid, 'execute')
      and not has_function_privilege('anon', p.oid, 'execute')),
  2, 'claim_reminder and drop_subscription are SECURITY INVOKER with an empty search_path, for service_role only');
select is(
  has_function_privilege('authenticated', 'private.touch_children_on_restore()', 'execute')
    or has_function_privilege('anon', 'private.touch_children_on_restore()', 'execute')
    or has_function_privilege('public', 'private.touch_children_on_restore()', 'execute'),
  false, 'the restore trigger function cannot be executed by clients');
select is(
  (select p.proconfig from pg_proc p where p.oid = 'private.touch_children_on_restore()'::regprocedure),
  array['search_path=""'], 'the restore trigger function pins an empty search_path');
select is(has_schema_privilege('anon', 'private', 'usage'), false, 'anon cannot use the private schema');

-- Owner rights
select pg_temp.as_owner();
create function pg_temp.owner_delete() returns int language plpgsql as $$
declare n int;
begin
  begin
    delete from public.area;
    get diagnostics n = row_count;
  exception when insufficient_privilege then n := 0;
  end;
  return n;
end;
$$;
select is(pg_temp.owner_delete(), 0, 'an owner DELETE touches no rows');
select throws_ok(
  $$ update public.area set user_id = 'bbbbbbbb-0000-4000-8000-000000000002' $$,
  '23514', 'id and user_id cannot change', 'an owner cannot move a row to a real second user (trigger)');
reset role;
-- With the trigger off, the update policy's WITH CHECK is what stops it.
alter table public.area disable trigger area_merge;
select pg_temp.as_owner();
select throws_ok(
  $$ update public.area set user_id = 'bbbbbbbb-0000-4000-8000-000000000002' $$,
  '42501', null, 'an owner cannot move a row to a real second user (policy)');
reset role;
-- Control: with the trigger off and the policy dropped, the same update goes through,
-- so the two assertions above really depend on those guards.
drop policy area_update_own on public.area;
select pg_temp.as_owner();
select lives_ok(
  $$ update public.area set user_id = 'bbbbbbbb-0000-4000-8000-000000000002' $$,
  'without the trigger and the policy the transfer succeeds (the test has teeth)');
select throws_ok($$ truncate public.area $$, '42501', null, 'an owner cannot TRUNCATE');
reset role;

-- Checks
select throws_ok(
  $$ insert into public.checkin (id, user_id, created_hlc, updated_hlc, device_id, habit_id, local_date, value, action)
     values (gen_random_uuid(), 'aaaaaaaa-0000-4000-8000-000000000001', '018f00000000-0000-a', '018f00000000-0000-a', gen_random_uuid(), gen_random_uuid(), '2026-12-06', 0, 'add') $$,
  '23514', null, 'a check-in value must be above 0');
select throws_ok(
  $$ insert into public.habit_schedule (id, user_id, created_hlc, updated_hlc, device_id, habit_id, effective_from, rule, quantity_target)
     values (gen_random_uuid(), 'aaaaaaaa-0000-4000-8000-000000000001', '018f00000000-0000-a', '018f00000000-0000-a', gen_random_uuid(), gen_random_uuid(), '2026-12-06', 'daily', 0) $$,
  '23514', null, 'a quantity target must be above 0');
select throws_ok(
  $$ insert into public.habit_schedule (id, user_id, created_hlc, updated_hlc, device_id, habit_id, effective_from, rule, days)
     values (gen_random_uuid(), 'aaaaaaaa-0000-4000-8000-000000000001', '018f00000000-0000-a', '018f00000000-0000-a', gen_random_uuid(), gen_random_uuid(), '2026-12-06', 'set_days', '{}') $$,
  '23514', null, 'set_days needs at least one day');
select throws_ok(
  $$ insert into public.area (id, user_id, created_hlc, updated_hlc, device_id, name, icon)
     values (gen_random_uuid(), 'aaaaaaaa-0000-4000-8000-000000000001', '018f00000000-0000-a', '018f00000000-0000-a', gen_random_uuid(), repeat('x', 101), 'y') $$,
  '23514', null, 'text length is limited');
select throws_ok(
  $$ insert into public.user_settings (id, user_id, created_hlc, updated_hlc, device_id, prefs)
     values ('aaaaaaaa-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', '018f00000000-0000-a', '018f00000000-0000-a', gen_random_uuid(), jsonb_build_object('x', repeat('y', 20000))) $$,
  '23514', null, 'jsonb size is limited');
select throws_ok(
  $$ insert into public.user_settings (id, user_id, created_hlc, updated_hlc, device_id)
     values (gen_random_uuid(), 'aaaaaaaa-0000-4000-8000-000000000001', '018f00000000-0000-a', '018f00000000-0000-a', gen_random_uuid()) $$,
  '23514', null, 'user_settings id must equal user_id');

select * from finish();
rollback;
