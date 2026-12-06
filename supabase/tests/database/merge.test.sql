begin;
select plan(16);

insert into auth.users (id, instance_id, aud, role, email)
values ('aaaaaaaa-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@example.test');

-- Stamps: <12 hex ms>-<4 hex counter>-<node>. Larger = newer.
-- h1 < h2 < h3 < h4, all well in the past.
create function pg_temp.h(n int, node text) returns text language sql as
$$ select lpad(to_hex(1700000000000 + n * 1000), 12, '0') || '-0000-' || node $$;

-- A habit created on device A at h1, then recoloured on A at h3.
insert into public.habit (id, user_id, created_hlc, updated_hlc, device_id, name, icon, color, field_hlc)
values ('11111111-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001',
  pg_temp.h(1, 'a'), pg_temp.h(3, 'a'), 'cccccccc-0000-4000-8000-00000000000a',
  'Workout', 'dumbbell', 'indigo',
  jsonb_build_object('name', pg_temp.h(1, 'a'), 'icon', pg_temp.h(1, 'a'), 'color', pg_temp.h(3, 'a')));

-- 1. Rename on device B (h2, older than the recolour) merges with the recolour.
insert into public.habit (id, user_id, created_hlc, updated_hlc, device_id, name, icon, color, field_hlc)
values ('11111111-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001',
  pg_temp.h(1, 'a'), pg_temp.h(2, 'b'), 'cccccccc-0000-4000-8000-00000000000b',
  'Lift', 'dumbbell', 'clay',
  jsonb_build_object('name', pg_temp.h(2, 'b'), 'icon', pg_temp.h(1, 'a'), 'color', pg_temp.h(1, 'a')))
on conflict (id) do update set
  name = excluded.name, icon = excluded.icon, color = excluded.color,
  updated_hlc = excluded.updated_hlc, device_id = excluded.device_id, field_hlc = excluded.field_hlc;
select results_eq(
  $$ select name, color, updated_hlc = pg_temp.h(3, 'a') collate "C", device_id::text from public.habit $$,
  $$ values ('Lift', 'indigo', true, 'cccccccc-0000-4000-8000-00000000000a') $$,
  'rename on one device and recolour on another both survive; updated_hlc is not lowered'
);

-- 2. A stale full-row upsert (everything at h1) changes nothing.
insert into public.habit (id, user_id, created_hlc, updated_hlc, device_id, name, icon, color, field_hlc)
values ('11111111-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001',
  pg_temp.h(1, 'a'), pg_temp.h(1, 'a'), 'cccccccc-0000-4000-8000-00000000000a',
  'Workout', 'old-icon', 'moss',
  jsonb_build_object('name', pg_temp.h(1, 'a'), 'icon', pg_temp.h(1, 'a'), 'color', pg_temp.h(1, 'a')))
on conflict (id) do update set
  name = excluded.name, icon = excluded.icon, color = excluded.color,
  updated_hlc = excluded.updated_hlc, field_hlc = excluded.field_hlc;
select results_eq(
  $$ select name, icon, color, updated_hlc = pg_temp.h(3, 'a') collate "C" from public.habit $$,
  $$ values ('Lift', 'dumbbell', 'indigo', true) $$,
  'a stale full-row upsert cannot undo newer values or lower updated_hlc'
);

-- 3. A newer edit wins, and the merged field_hlc keeps the newest stamp per field.
update public.habit set name = 'Run', updated_hlc = pg_temp.h(4, 'b'),
  field_hlc = jsonb_build_object('name', pg_temp.h(4, 'b'))
where id = '11111111-0000-4000-8000-000000000001';
select results_eq(
  $$ select name, updated_hlc = pg_temp.h(4, 'b') collate "C",
       (field_hlc ->> 'name') = pg_temp.h(4, 'b') collate "C", (field_hlc ->> 'color') = pg_temp.h(3, 'a') collate "C" from public.habit $$,
  $$ values ('Run', true, true, true) $$,
  'a newer edit wins its field and field_hlc keeps the newest stamp per field'
);

-- 4. Delete beats a concurrent edit, in either order.
update public.habit set deleted_at = '2026-12-06T10:00:00Z', updated_hlc = pg_temp.h(5, 'a'),
  field_hlc = jsonb_build_object('deleted_at', pg_temp.h(5, 'a'))
where id = '11111111-0000-4000-8000-000000000001';
update public.habit set deleted_at = null, name = 'Edited later', updated_hlc = pg_temp.h(6, 'b'),
  field_hlc = jsonb_build_object('name', pg_temp.h(6, 'b'))
where id = '11111111-0000-4000-8000-000000000001';
select results_eq(
  $$ select name, deleted_at is not null from public.habit $$,
  $$ values ('Edited later', true) $$,
  'an edit made after a delete merges but does not resurrect the row'
);

-- 5. An explicit restore with a newer stamp does bring it back.
update public.habit set deleted_at = null, updated_hlc = pg_temp.h(7, 'a'),
  field_hlc = jsonb_build_object('deleted_at', pg_temp.h(7, 'a'))
where id = '11111111-0000-4000-8000-000000000001';
select is((select deleted_at from public.habit), null, 'a restore stamped after the delete clears deleted_at');

-- 6. Delete arriving after an edit (other order) also wins.
update public.habit set deleted_at = '2026-12-06T11:00:00Z', updated_hlc = pg_temp.h(8, 'b'),
  field_hlc = jsonb_build_object('deleted_at', pg_temp.h(8, 'b'))
where id = '11111111-0000-4000-8000-000000000001';
select isnt((select deleted_at from public.habit), null, 'a delete is kept');

-- 7. created_hlc, id and user_id are immutable.
select throws_ok(
  $$ update public.habit set user_id = 'bbbbbbbb-0000-4000-8000-000000000002' $$,
  '23514', 'id and user_id cannot change', 'user_id cannot be changed');
update public.habit set created_hlc = pg_temp.h(9, 'z');
select is((select created_hlc = pg_temp.h(1, 'a') collate "C" from public.habit), true, 'created_hlc is never rewritten');

-- 8. Map columns merge per key: theme on one device, section name on another.
insert into public.user_settings (id, user_id, created_hlc, updated_hlc, device_id, prefs, field_hlc)
values ('aaaaaaaa-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001',
  pg_temp.h(1, 'a'), pg_temp.h(3, 'a'), 'cccccccc-0000-4000-8000-00000000000a',
  '{"theme":"dark"}', jsonb_build_object('prefs.theme', pg_temp.h(3, 'a')));
update public.user_settings set prefs = '{"section_names":{"habits":"Rituals"}}',
  updated_hlc = pg_temp.h(2, 'b'), device_id = 'cccccccc-0000-4000-8000-00000000000b',
  field_hlc = jsonb_build_object('prefs.section_names', pg_temp.h(2, 'b'));
select is(
  (select prefs from public.user_settings),
  '{"theme":"dark","section_names":{"habits":"Rituals"}}'::jsonb,
  'prefs merge per key: a theme change and a section rename on two devices both survive'
);
update public.user_settings set prefs = '{"theme":"light"}', updated_hlc = pg_temp.h(1, 'b'),
  field_hlc = jsonb_build_object('prefs.theme', pg_temp.h(1, 'b'));
select is((select prefs ->> 'theme' from public.user_settings), 'dark', 'an older prefs key does not overwrite a newer one');

-- 9. Goal weights merge per key too.
insert into public.goal (id, user_id, created_hlc, updated_hlc, device_id, name, type, weights, field_hlc)
values ('22222222-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001',
  pg_temp.h(1, 'a'), pg_temp.h(2, 'a'), 'cccccccc-0000-4000-8000-00000000000a', 'Get fit', 'mixed',
  '{"h1":60}', jsonb_build_object('weights.h1', pg_temp.h(2, 'a')));
update public.goal set weights = '{"h2":40}', updated_hlc = pg_temp.h(3, 'b'),
  field_hlc = jsonb_build_object('weights.h2', pg_temp.h(3, 'b'));
select is((select weights from public.goal), '{"h1":60,"h2":40}'::jsonb, 'goal weights merge per key');

-- 10. Coupled fields travel together: journal body and enc.
insert into public.journal_entry (id, user_id, created_hlc, updated_hlc, device_id, local_date, body, enc, field_hlc)
values ('33333333-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001',
  pg_temp.h(1, 'a'), pg_temp.h(3, 'a'), 'cccccccc-0000-4000-8000-00000000000a', '2026-12-06',
  'cipher-A', '{"iv":"A"}', jsonb_build_object('body', pg_temp.h(3, 'a'), 'enc', pg_temp.h(3, 'a'), 'local_date', pg_temp.h(1, 'a')));
update public.journal_entry set body = 'cipher-B', enc = '{"iv":"B"}', updated_hlc = pg_temp.h(2, 'b'),
  field_hlc = jsonb_build_object('body', pg_temp.h(2, 'b'), 'enc', pg_temp.h(4, 'b'));
select results_eq(
  $$ select body, enc::text from public.journal_entry $$,
  $$ values ('cipher-A', '{"iv": "A"}') $$,
  'body and enc are taken together: the newer body decides, never a mixed pair'
);

-- 11. The server rejects a stamp too far in the future.
select throws_ok(
  format($$ insert into public.area (id, user_id, created_hlc, updated_hlc, device_id, name, icon)
    values (gen_random_uuid(), 'aaaaaaaa-0000-4000-8000-000000000001', %L, %L, gen_random_uuid(), 'x', 'y') $$,
    lpad(to_hex(((extract(epoch from now()) + 10 * 86400) * 1000)::bigint), 12, '0') || '-0000-a',
    pg_temp.h(1, 'a')),
  '23514', null, 'an HLC more than 3 days in the future is refused');

-- 12. Purge removes old tombstones and a habit's check-ins, keeps the rest.
insert into public.checkin (id, user_id, created_hlc, updated_hlc, device_id, habit_id, local_date, action)
values (gen_random_uuid(), 'aaaaaaaa-0000-4000-8000-000000000001', pg_temp.h(1, 'a'), pg_temp.h(1, 'a'),
  gen_random_uuid(), '11111111-0000-4000-8000-000000000001', '2026-12-06', 'add');
set local session_replication_role = replica;
update public.habit set server_updated_at = now() - interval '31 days';
set local session_replication_role = origin;
select is(public.purge_tombstones(), 2, 'purge removes a 31-day-old tombstone and its check-in');
select is(
  (select count(*)::int from public.goal) + (select count(*)::int from public.user_settings),
  2, 'purge keeps live rows');

select is((select count(*)::int from cron.job where jobname = 'purge-tombstones'), 1, 'the daily purge job is scheduled');

select * from finish();
rollback;
