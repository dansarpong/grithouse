begin;
select plan(19);

insert into auth.users (id, instance_id, aud, role, email)
values ('aaaaaaaa-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@example.test');
-- Other accounts' rows (a dirty local database) would break the whole-table checks below; this is rolled back.
delete from auth.users where id <> 'aaaaaaaa-0000-4000-8000-000000000001';

-- Two devices record the same XP source with different ids. M3 pushes with
-- "insert ... on conflict do nothing" and no conflict target, which also absorbs the
-- (user_id, kind, ref_id) unique violation, so the second push neither errors nor adds a row.
select lives_ok(
  $$ insert into public.activity_event (id, user_id, created_hlc, updated_hlc, device_id, kind, local_date, ref_id)
     values (gen_random_uuid(), 'aaaaaaaa-0000-4000-8000-000000000001', '018f00000000-0000-a', '018f00000000-0000-a', gen_random_uuid(), 'journal_entry', '2026-12-06', '0190aaaa-0000-7000-8000-0000000000e1')
     on conflict do nothing $$,
  'device A pushes a journal XP event');
select lives_ok(
  $$ insert into public.activity_event (id, user_id, created_hlc, updated_hlc, device_id, kind, local_date, ref_id)
     values (gen_random_uuid(), 'aaaaaaaa-0000-4000-8000-000000000001', '018f00000000-0000-b', '018f00000000-0000-b', gen_random_uuid(), 'journal_entry', '2026-12-06', '0190aaaa-0000-7000-8000-0000000000e1')
     on conflict do nothing $$,
  'device B pushes the same (kind, ref_id) with a different id without an error');
select is((select count(*)::int from public.activity_event), 1, 'the event counts once');

select lives_ok(
  $$ insert into public.activity_event (id, user_id, created_hlc, updated_hlc, device_id, kind, local_date, ref_id)
     values (gen_random_uuid(), 'aaaaaaaa-0000-4000-8000-000000000001', '018f00000000-0000-a', '018f00000000-0000-a', gen_random_uuid(), 'quest_completed', '2026-12-06', 'w-2026-12-01'),
            (gen_random_uuid(), 'aaaaaaaa-0000-4000-8000-000000000001', '018f00000000-0000-a', '018f00000000-0000-a', gen_random_uuid(), 'achievement_unlocked', '2026-12-06', 'first-week')
     on conflict do nothing $$,
  'quest_completed and achievement_unlocked are valid kinds');

-- Without a conflict target the same duplicate is an error only if on conflict is left off.
select throws_ok(
  $$ insert into public.activity_event (id, user_id, created_hlc, updated_hlc, device_id, kind, local_date, ref_id)
     values (gen_random_uuid(), 'aaaaaaaa-0000-4000-8000-000000000001', '018f00000000-0000-b', '018f00000000-0000-b', gen_random_uuid(), 'journal_entry', '2026-12-06', '0190aaaa-0000-7000-8000-0000000000e1') $$,
  '23505', null, 'a plain duplicate insert is a unique violation, so M3 must use on conflict do nothing');

-- push_append_only: what the client calls. PostgREST's upsert would name the primary key as the
-- conflict target, which does not absorb a duplicate (kind, ref_id) under another id.
select is(has_function_privilege('authenticated', 'public.push_append_only(text, jsonb)', 'execute'), true, 'authenticated can run push_append_only');
select is(
  has_function_privilege('anon', 'public.push_append_only(text, jsonb)', 'execute')
    or has_function_privilege('public', 'public.push_append_only(text, jsonb)', 'execute'),
  false, 'anon and public cannot');
select is((select prosecdef from pg_proc where proname = 'push_append_only'), false, 'push_append_only is SECURITY INVOKER');
select is((select proconfig from pg_proc where proname = 'push_append_only'), array['search_path=""'], 'push_append_only has an empty search_path');

select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);
set local role authenticated;

create function pg_temp.ev(id text, ref text, uid text default 'aaaaaaaa-0000-4000-8000-000000000001') returns jsonb language sql as $$
  select jsonb_build_object('id', id, 'user_id', uid, 'created_hlc', '018f00000000-0000-a', 'updated_hlc', '018f00000000-0000-a',
    'device_id', 'cccccccc-0000-4000-8000-00000000000a', 'deleted_at', null, 'kind', 'task_completed', 'local_date', '2026-12-06', 'ref_id', ref) $$;

select is(
  public.push_append_only('activity_event', jsonb_build_array(pg_temp.ev('c0000000-0000-4000-8000-000000000001', 'task-1'))),
  '{"dropped": []}'::jsonb, 'a new event is stored and nothing is dropped');
select is(
  public.push_append_only('activity_event', jsonb_build_array(pg_temp.ev('c0000000-0000-4000-8000-000000000002', 'task-1'))),
  '{"dropped": ["c0000000-0000-4000-8000-000000000002"]}'::jsonb,
  'the same source under another id is ignored without an error, and its id comes back as dropped');
select is(
  public.push_append_only('activity_event', jsonb_build_array(pg_temp.ev('c0000000-0000-4000-8000-000000000001', 'task-1'))),
  '{"dropped": []}'::jsonb, 'sending the same row again is a no-op, not a drop');
select is(
  public.push_append_only('activity_event', jsonb_build_array(
    pg_temp.ev('c0000000-0000-4000-8000-000000000003', 'task-2'), pg_temp.ev('c0000000-0000-4000-8000-000000000004', 'task-1'))),
  '{"dropped": ["c0000000-0000-4000-8000-000000000004"]}'::jsonb, 'a mixed batch stores the new row and drops only the duplicate');
select is((select count(*)::int from public.activity_event where ref_id in ('task-1', 'task-2')), 2, 'two sources, two events');
select throws_ok(
  $$ select public.push_append_only('activity_event', jsonb_build_array(pg_temp.ev('c0000000-0000-4000-8000-000000000005', 'task-9', 'bbbbbbbb-0000-4000-8000-000000000002'))) $$,
  '42501', null, 'a row for another user is refused by row-level security');
select throws_ok(
  $$ select public.push_append_only('habit', '[]'::jsonb) $$,
  '22023', 'not an append-only table', 'an editable table is refused');
select throws_ok(
  $$ select public.push_append_only('activity_event; drop table public.habit', '[]'::jsonb) $$,
  '22023', 'not an append-only table', 'a table name is never run as SQL');
select throws_ok(
  $$ select public.push_append_only('activity_event', '{"a":1}'::jsonb) $$,
  '22023', null, 'rows must be an array');
select is(
  public.push_append_only('checkin', jsonb_build_array(jsonb_build_object('id', 'c1000000-0000-4000-8000-000000000001', 'user_id', 'aaaaaaaa-0000-4000-8000-000000000001',
    'created_hlc', '018f00000000-0000-a', 'updated_hlc', '018f00000000-0000-a', 'device_id', 'cccccccc-0000-4000-8000-00000000000a', 'deleted_at', null,
    'habit_id', 'c2000000-0000-4000-8000-000000000001', 'local_date', '2026-12-06', 'value', 1, 'action', 'add'))),
  '{"dropped": []}'::jsonb, 'other append-only tables take rows the same way') ;
reset role;

select * from finish();
rollback;
