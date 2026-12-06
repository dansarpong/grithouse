begin;
select plan(6);

insert into auth.users (id, instance_id, aud, role, email)
values
  ('aaaaaaaa-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@example.test'),
  ('bbbbbbbb-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b@example.test');
delete from auth.users where id not in ('aaaaaaaa-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000002');

create function pg_temp.h(n int, node text) returns text language sql as
$$ select lpad(to_hex(1700000000000 + n * 1000), 12, '0') || '-0000-' || node $$;

-- A deleted habit with a check-in and a schedule version, all aged 40 days: the children are older
-- than the tombstone, as in real use. User B has one of each too.
insert into public.habit (id, user_id, created_hlc, updated_hlc, device_id, name, icon, color, deleted_at, field_hlc)
values
  ('11111111-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', pg_temp.h(1, 'a'), pg_temp.h(5, 'a'), gen_random_uuid(), 'Mine', 'dumbbell', 'clay', '2026-12-06T10:00:00Z', jsonb_build_object('deleted_at', pg_temp.h(5, 'a'))),
  ('11111111-0000-4000-8000-000000000002', 'bbbbbbbb-0000-4000-8000-000000000002', pg_temp.h(1, 'a'), pg_temp.h(5, 'a'), gen_random_uuid(), 'Theirs', 'dumbbell', 'clay', '2026-12-06T10:00:00Z', jsonb_build_object('deleted_at', pg_temp.h(5, 'a')));
insert into public.checkin (id, user_id, created_hlc, updated_hlc, device_id, habit_id, local_date, action)
values
  ('22222222-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', pg_temp.h(2, 'a'), pg_temp.h(2, 'a'), gen_random_uuid(), '11111111-0000-4000-8000-000000000001', '2026-12-05', 'add'),
  ('22222222-0000-4000-8000-000000000002', 'bbbbbbbb-0000-4000-8000-000000000002', pg_temp.h(2, 'a'), pg_temp.h(2, 'a'), gen_random_uuid(), '11111111-0000-4000-8000-000000000002', '2026-12-05', 'add');
insert into public.habit_schedule (id, user_id, created_hlc, updated_hlc, device_id, habit_id, effective_from, rule)
values
  ('33333333-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', pg_temp.h(2, 'a'), pg_temp.h(2, 'a'), gen_random_uuid(), '11111111-0000-4000-8000-000000000001', '2026-12-01', 'daily'),
  ('33333333-0000-4000-8000-000000000002', 'bbbbbbbb-0000-4000-8000-000000000002', pg_temp.h(2, 'a'), pg_temp.h(2, 'a'), gen_random_uuid(), '11111111-0000-4000-8000-000000000002', '2026-12-01', 'daily');
set local session_replication_role = replica;
update public.checkin set server_updated_at = now() - interval '40 days';
update public.habit_schedule set server_updated_at = now() - interval '40 days';
set local session_replication_role = origin;

grant execute on function pg_temp.h(int, text) to authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);
set local role authenticated;

-- A device that is not restoring anything: an edit leaves the children alone.
update public.habit set name = 'Renamed', updated_hlc = pg_temp.h(6, 'a'),
  field_hlc = field_hlc || jsonb_build_object('name', pg_temp.h(6, 'a')) where id = '11111111-0000-4000-8000-000000000001';
select is((select count(*)::int from public.checkin where server_updated_at > now() - interval '1 day'), 0,
  'editing a deleted habit leaves its check-ins where they were');

-- A restore stamped after the delete.
update public.habit set deleted_at = null, updated_hlc = pg_temp.h(7, 'b'),
  field_hlc = field_hlc || jsonb_build_object('deleted_at', pg_temp.h(7, 'b')) where id = '11111111-0000-4000-8000-000000000001';
select is((select deleted_at from public.habit where id = '11111111-0000-4000-8000-000000000001'), null, 'the restore merged');
select is((select count(*)::int from public.checkin where id = '22222222-0000-4000-8000-000000000001' and server_updated_at > now() - interval '1 minute'), 1,
  'a restore touches the habit''s check-ins, so every device pulls them again');
select is((select count(*)::int from public.habit_schedule where id = '33333333-0000-4000-8000-000000000001' and server_updated_at > now() - interval '1 minute'), 1,
  'and its schedule versions');

-- A restore that loses to a newer delete restores nothing, and a re-sent old restore changes nothing.
update public.habit set deleted_at = '2026-12-06T12:00:00Z', updated_hlc = pg_temp.h(8, 'a'),
  field_hlc = field_hlc || jsonb_build_object('deleted_at', pg_temp.h(8, 'a')) where id = '11111111-0000-4000-8000-000000000001';
reset role;
set local session_replication_role = replica;
update public.checkin set server_updated_at = now() - interval '40 days';
set local session_replication_role = origin;
set local role authenticated;
update public.habit set deleted_at = null, updated_hlc = pg_temp.h(7, 'b'),
  field_hlc = field_hlc || jsonb_build_object('deleted_at', pg_temp.h(7, 'b')) where id = '11111111-0000-4000-8000-000000000001';
select is((select count(*)::int from public.checkin where server_updated_at > now() - interval '1 day'), 0,
  'an old restore re-sent after a newer delete touches nothing');

-- Another user's habit and rows are never touched (the trigger is scoped by user and habit).
reset role;
select is((select count(*)::int from public.checkin where user_id = 'bbbbbbbb-0000-4000-8000-000000000002' and server_updated_at > now() - interval '1 day'), 0,
  'another account''s check-ins are untouched');

select * from finish();
rollback;
