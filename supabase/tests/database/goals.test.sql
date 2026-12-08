begin;
select plan(10);

insert into auth.users (id, instance_id, aud, role, email)
values ('aaaaaaaa-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@example.test');
delete from auth.users where id <> 'aaaaaaaa-0000-4000-8000-000000000001';

create function pg_temp.h(n int, node text) returns text language sql as
$$ select lpad(to_hex(1700000000000 + n * 1000), 12, '0') || '-0000-' || node $$;

-- A goal made on device A at h1, then marked achieved on A at h3 (status and achieved_on share a stamp).
insert into public.goal (id, user_id, created_hlc, updated_hlc, device_id, name, type, target, status, achieved_on, field_hlc)
values ('11111111-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001',
  pg_temp.h(1, 'a'), pg_temp.h(3, 'a'), 'cccccccc-0000-4000-8000-00000000000a',
  'Get fit', 'total', 48, 'achieved', '2026-12-06',
  jsonb_build_object('name', pg_temp.h(1, 'a'), 'type', pg_temp.h(1, 'a'), 'target', pg_temp.h(1, 'a'),
    'status', pg_temp.h(3, 'a'), 'achieved_on', pg_temp.h(3, 'a')));

-- 1. Device B dropped the goal at h2 (older): its status and achieved_on lose together, never one each.
update public.goal set status = 'dropped', achieved_on = null, updated_hlc = pg_temp.h(2, 'b'),
  field_hlc = jsonb_build_object('status', pg_temp.h(2, 'b'), 'achieved_on', pg_temp.h(2, 'b'))
where id = '11111111-0000-4000-8000-000000000001';
select results_eq(
  $$ select status, achieved_on::text from public.goal $$,
  $$ values ('achieved', '2026-12-06') $$,
  'an older drop does not take achieved_on away from a newer achieve'
);

-- 2. A newer reopen (h4, achieved_on cleared) wins as a pair.
update public.goal set status = 'in_progress', achieved_on = null, updated_hlc = pg_temp.h(4, 'b'),
  field_hlc = jsonb_build_object('status', pg_temp.h(4, 'b'), 'achieved_on', pg_temp.h(4, 'b'))
where id = '11111111-0000-4000-8000-000000000001';
select results_eq(
  $$ select status, achieved_on::text from public.goal $$,
  $$ values ('in_progress', null) $$,
  'a newer reopen takes status and achieved_on together'
);

-- 3. A write that carries the old status at h3 but a newer achieved_on stamp cannot split the pair:
-- the group's stamp is the status stamp, so the pair stays with the newer reopen.
update public.goal set status = 'achieved', achieved_on = '2026-12-07', updated_hlc = pg_temp.h(5, 'c'),
  field_hlc = jsonb_build_object('status', pg_temp.h(3, 'c'), 'achieved_on', pg_temp.h(5, 'c'))
where id = '11111111-0000-4000-8000-000000000001';
select results_eq(
  $$ select status, achieved_on::text from public.goal $$,
  $$ values ('in_progress', null) $$,
  'achieved_on follows its group leader’s stamp, not its own'
);

-- 4. A link closes as an ordinary mutable row: unlinked_on from another device merges per field.
insert into public.habit_goal_link (id, user_id, created_hlc, updated_hlc, device_id, habit_id, goal_id, linked_on, field_hlc)
values ('22222222-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001',
  pg_temp.h(1, 'a'), pg_temp.h(1, 'a'), 'cccccccc-0000-4000-8000-00000000000a',
  gen_random_uuid(), '11111111-0000-4000-8000-000000000001', '2026-12-01',
  jsonb_build_object('habit_id', pg_temp.h(1, 'a'), 'goal_id', pg_temp.h(1, 'a'), 'linked_on', pg_temp.h(1, 'a'), 'weight', pg_temp.h(1, 'a')));
update public.habit_goal_link set unlinked_on = '2026-12-05', updated_hlc = pg_temp.h(2, 'b'),
  field_hlc = jsonb_build_object('unlinked_on', pg_temp.h(2, 'b'))
where id = '22222222-0000-4000-8000-000000000001';
select results_eq(
  $$ select linked_on::text, unlinked_on::text from public.habit_goal_link $$,
  $$ values ('2026-12-01', '2026-12-05') $$,
  'closing a link on one device keeps the link''s other fields'
);

-- 5. Deleting a goal leaves its links alone (they are never tombstoned with it).
update public.goal set deleted_at = now(), updated_hlc = pg_temp.h(6, 'a'),
  field_hlc = jsonb_build_object('deleted_at', pg_temp.h(6, 'a'))
where id = '11111111-0000-4000-8000-000000000001';
select is((select count(*)::int from public.habit_goal_link where deleted_at is null), 1,
  'a goal''s tombstone does not touch its links');

-- 6-7. A goal's dates stay in range, and an end can't precede its start.
select throws_ok(
  $$ insert into public.goal (id, user_id, created_hlc, updated_hlc, device_id, name, type, target, starts_on, field_hlc)
     values (gen_random_uuid(), 'aaaaaaaa-0000-4000-8000-000000000001', pg_temp.h(1, 'a'), pg_temp.h(1, 'a'),
       gen_random_uuid(), 'Far', 'total', 1, '12026-01-01', '{}') $$,
  '23514', null, 'a five-digit year is refused');
-- Two devices edit one goal at once: A moves the start later, B moves the end earlier. The merged
-- row has the end before the start, and it is accepted so the devices converge.
insert into public.goal (id, user_id, created_hlc, updated_hlc, device_id, name, type, target, starts_on, ends_on, field_hlc)
values ('11111111-0000-4000-8000-000000000009', 'aaaaaaaa-0000-4000-8000-000000000001',
  pg_temp.h(1, 'a'), pg_temp.h(1, 'a'), 'cccccccc-0000-4000-8000-00000000000a', 'Dates', 'total', 1,
  '2026-11-01', '2026-12-31',
  jsonb_build_object('starts_on', pg_temp.h(1, 'a'), 'ends_on', pg_temp.h(1, 'a')));
update public.goal set starts_on = '2026-12-20', updated_hlc = pg_temp.h(2, 'a'),
  field_hlc = jsonb_build_object('starts_on', pg_temp.h(2, 'a'))
where id = '11111111-0000-4000-8000-000000000009';
select lives_ok(
  $$ update public.goal set ends_on = '2026-12-10', updated_hlc = pg_temp.h(3, 'b'),
       field_hlc = jsonb_build_object('ends_on', pg_temp.h(3, 'b'))
     where id = '11111111-0000-4000-8000-000000000009' $$,
  'a merge that leaves the end before the start is accepted');
select results_eq(
  $$ select starts_on::text, ends_on::text from public.goal where id = '11111111-0000-4000-8000-000000000009' $$,
  $$ values ('2026-12-20', '2026-12-10') $$,
  'both edits are kept');

-- 8-9. Purge removes a link whose goal or habit is gone, once it is a day old; a fresh one waits.
insert into public.habit_goal_link (id, user_id, created_hlc, updated_hlc, device_id, habit_id, goal_id, linked_on, field_hlc)
values ('22222222-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001',
  pg_temp.h(1, 'a'), pg_temp.h(1, 'a'), 'cccccccc-0000-4000-8000-00000000000a',
  gen_random_uuid(), gen_random_uuid(), '2026-12-01', '{}');
set local session_replication_role = replica;
update public.habit_goal_link set server_updated_at = now() - interval '2 days'
where id = '22222222-0000-4000-8000-000000000001';
set local session_replication_role = origin;
select private.purge_tombstones();
select is((select count(*)::int from public.habit_goal_link where id = '22222222-0000-4000-8000-000000000001'), 0,
  'purge removes an old link whose habit is gone');
select is((select count(*)::int from public.habit_goal_link where id = '22222222-0000-4000-8000-000000000002'), 1,
  'purge leaves a link made in the last day, which may be ahead of its goal');

select * from finish();
rollback;
