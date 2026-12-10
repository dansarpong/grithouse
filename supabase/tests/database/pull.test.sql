begin;
select plan(15);

insert into auth.users (id, instance_id, aud, role, email)
values
  ('aaaaaaaa-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@example.test'),
  ('bbbbbbbb-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b@example.test');
-- Other accounts' rows (a dirty local database) would break the whole-table checks below; this is rolled back.
delete from auth.users where id <> 'aaaaaaaa-0000-4000-8000-000000000001' and id <> 'bbbbbbbb-0000-4000-8000-000000000002';

-- Four rows across three tables, two of them stamped in the same instant, one of user B.
-- (server_updated_at is set by the trigger, so fix it afterwards.)
insert into public.habit (id, user_id, created_hlc, updated_hlc, device_id, name, icon, color)
values
  ('00000000-0000-4000-8000-0000000000a1', 'aaaaaaaa-0000-4000-8000-000000000001', '018f00000000-0000-d', '018f00000000-0000-d', gen_random_uuid(), 'One', 'dumbbell', 'clay'),
  ('00000000-0000-4000-8000-0000000000a2', 'aaaaaaaa-0000-4000-8000-000000000001', '018f00000000-0000-d', '018f00000000-0000-d', gen_random_uuid(), 'Two', 'dumbbell', 'clay'),
  ('00000000-0000-4000-8000-0000000000b1', 'bbbbbbbb-0000-4000-8000-000000000002', '018f00000000-0000-d', '018f00000000-0000-d', gen_random_uuid(), 'Not mine', 'dumbbell', 'clay');
insert into public.checkin (id, user_id, created_hlc, updated_hlc, device_id, habit_id, local_date, action)
values ('00000000-0000-4000-8000-0000000000c1', 'aaaaaaaa-0000-4000-8000-000000000001', '018f00000000-0000-d', '018f00000000-0000-d', gen_random_uuid(), '00000000-0000-4000-8000-0000000000a1', '2026-12-06', 'add');
insert into public.habit_schedule (id, user_id, created_hlc, updated_hlc, device_id, habit_id, effective_from, rule)
values ('00000000-0000-4000-8000-0000000000d1', 'aaaaaaaa-0000-4000-8000-000000000001', '018f00000000-0000-d', '018f00000000-0000-d', gen_random_uuid(), '00000000-0000-4000-8000-0000000000a1', '2026-12-01', 'daily');

set local session_replication_role = replica;
update public.habit set server_updated_at = '2026-12-06 10:00:00.000001+00' where id = '00000000-0000-4000-8000-0000000000a1';
update public.habit set server_updated_at = '2026-12-06 10:00:00.000001+00' where id = '00000000-0000-4000-8000-0000000000a2';
update public.habit set server_updated_at = '2026-12-06 10:00:00.000001+00' where id = '00000000-0000-4000-8000-0000000000b1';
update public.checkin set server_updated_at = '2026-12-06 10:00:05+00';
update public.habit_schedule set server_updated_at = '2026-12-06 10:01:00+00';
set local session_replication_role = origin;

select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);
set local role authenticated;

create function pg_temp.pull(ts text, id text, n int default 500) returns jsonb
language sql as $$ select public.pull_changes(ts::timestamptz, id::uuid, n) -> 'rows' $$;

select is(jsonb_array_length(pg_temp.pull('1970-01-01', '00000000-0000-0000-0000-000000000000')), 4,
  'a first pull returns every row of the caller, across tables, and none of another user');
select is(
  (select array_agg(e ->> 't' order by ord) from jsonb_array_elements(pg_temp.pull('1970-01-01', '00000000-0000-0000-0000-000000000000')) with ordinality as x(e, ord)),
  array['habit', 'habit', 'checkin', 'habit_schedule'],
  'rows come in (server_updated_at, id) order, whatever table they are in');
select is(
  (select e ->> 'ts' from jsonb_array_elements(pg_temp.pull('1970-01-01', '00000000-0000-0000-0000-000000000000')) as x(e) limit 1),
  '2026-12-06T10:00:00.000001Z',
  'the stamp comes back as canonical 6-digit UTC text, so the client compares it as a string');
select is(
  (select (e -> 'r') ? 'server_updated_at' from jsonb_array_elements(pg_temp.pull('1970-01-01', '00000000-0000-0000-0000-000000000000')) as x(e) limit 1),
  false, 'rows carry no server_updated_at, which the client never stores');

-- Paging by (ts, id): two rows share an instant, so the id breaks the tie.
select is(
  (select array_agg(e #>> '{r,id}') from jsonb_array_elements(pg_temp.pull('1970-01-01', '00000000-0000-0000-0000-000000000000', 1)) as x(e)),
  array['00000000-0000-4000-8000-0000000000a1'], 'a page of 1 returns the first row');
select is(
  (select array_agg(e #>> '{r,id}') from jsonb_array_elements(pg_temp.pull('2026-12-06T10:00:00.000001Z', '00000000-0000-4000-8000-0000000000a1', 1)) as x(e)),
  array['00000000-0000-4000-8000-0000000000a2'], 'the next page starts after (ts, id) and does not skip the row stamped in the same instant');
select is(
  (select array_agg(e #>> '{r,id}') from jsonb_array_elements(pg_temp.pull('2026-12-06T10:00:00.000001Z', '00000000-0000-4000-8000-0000000000a2', 1)) as x(e)),
  array['00000000-0000-4000-8000-0000000000c1'], 'and then moves on to the next instant');
select is(jsonb_array_length(pg_temp.pull('2026-12-06T10:01:00Z', '00000000-0000-4000-8000-0000000000d1')), 0,
  'nothing newer than the last row is an empty list');

-- Tombstones travel like any change.
reset role;
update public.habit set deleted_at = now(), field_hlc = '{"deleted_at":"018f00000000-0001-d"}', updated_hlc = '018f00000000-0001-d'
  where id = '00000000-0000-4000-8000-0000000000a1';
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);
set local role authenticated;
select is(
  (select e #>> '{r,deleted_at}' is not null from jsonb_array_elements(pg_temp.pull('2026-12-06T10:01:00Z', '00000000-0000-4000-8000-0000000000d1', 5)) as x(e) limit 1),
  true, 'a tombstone is returned as a row with deleted_at set');

-- A user B sees only theirs.
select set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000002', 'role', 'authenticated')::text, true);
set local role authenticated;
select is(jsonb_array_length(pg_temp.pull('1970-01-01', '00000000-0000-0000-0000-000000000000')), 1, 'user B reads only their own row');

-- max_rows is clamped.
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);
set local role authenticated;
select is(jsonb_array_length(pg_temp.pull('1970-01-01', '00000000-0000-0000-0000-000000000000', 0)), 1, 'max_rows below 1 still returns a row rather than failing');

-- Callers without a session cannot use it.
reset role;
select is(has_function_privilege('anon', 'public.pull_changes(timestamptz, uuid, integer)', 'execute'), false, 'anon cannot execute pull_changes');
select is(has_function_privilege('authenticated', 'public.pull_changes(timestamptz, uuid, integer)', 'execute'), true, 'authenticated can execute pull_changes');
select ok(
  abs(extract(epoch from (public.pull_changes('1970-01-01', '00000000-0000-0000-0000-000000000000') ->> 'now')::timestamptz - now())) < 5
    and (public.pull_changes('1970-01-01', '00000000-0000-0000-0000-000000000000') ->> 'now') ~ '^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$',
  'the answer carries the server time as canonical UTC text, so a device can learn its clock offset');


select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
set local role authenticated;
select throws_ok($$ select public.pull_changes('1970-01-01', '00000000-0000-0000-0000-000000000000', 5) $$, '28000', 'not signed in', 'a token without a user is refused');

select * from finish();
rollback;
