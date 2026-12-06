begin;
select plan(33);

insert into auth.users (id, instance_id, aud, role, email)
values ('aaaaaaaa-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@example.test');
-- Other accounts' rows (a dirty local database) would break the whole-table checks below; this is rolled back.
delete from auth.users where id <> 'aaaaaaaa-0000-4000-8000-000000000001';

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

-- 2b. A write whose updated_hlc is newer but whose field stamps are all older merges nothing,
-- so updated_hlc and device_id do not move.
update public.habit set name = 'Spoof', updated_hlc = pg_temp.h(9, 'z'),
  device_id = 'cccccccc-0000-4000-8000-00000000000f',
  field_hlc = jsonb_build_object('name', pg_temp.h(1, 'z'))
where id = '11111111-0000-4000-8000-000000000001';
select results_eq(
  $$ select name, updated_hlc = pg_temp.h(3, 'a') collate "C", device_id::text from public.habit $$,
  $$ values ('Lift', true, 'cccccccc-0000-4000-8000-00000000000a') $$,
  'updated_hlc and device_id move only when a field actually merged'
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

-- 5b. A delete re-sent with a stamp older than the restore does not undo the restore.
update public.habit set deleted_at = '2026-12-06T09:00:00Z', updated_hlc = pg_temp.h(5, 'a'),
  field_hlc = jsonb_build_object('deleted_at', pg_temp.h(5, 'a'))
where id = '11111111-0000-4000-8000-000000000001';
select is((select deleted_at from public.habit), null, 'an older delete re-sent after a newer restore leaves the row live');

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

-- 11b. The bound is 1 day, and every stamp in field_hlc is checked, not just updated_hlc.
select throws_ok(
  format($$ insert into public.area (id, user_id, created_hlc, updated_hlc, device_id, name, icon)
    values (gen_random_uuid(), 'aaaaaaaa-0000-4000-8000-000000000001', %L, %L, gen_random_uuid(), 'x', 'y') $$,
    lpad(to_hex(((extract(epoch from now()) + 2 * 86400) * 1000)::bigint), 12, '0') || '-0000-a',
    pg_temp.h(1, 'a')),
  '23514', null, 'an HLC 2 days in the future is refused');
select throws_ok(
  $$ update public.habit set field_hlc = jsonb_build_object('name', 'not-a-stamp') $$,
  '23514', null, 'a malformed stamp in field_hlc is refused on update');
select throws_ok(
  format($$ update public.habit set name = 'Future', field_hlc = jsonb_build_object('name', %L) $$,
    lpad(to_hex(((extract(epoch from now()) + 5 * 86400) * 1000)::bigint), 12, '0') || '-0000-a'),
  '23514', null, 'a future stamp in field_hlc is refused on update');
select throws_ok(
  format($$ insert into public.area (id, user_id, created_hlc, updated_hlc, device_id, name, icon, field_hlc)
    values (gen_random_uuid(), 'aaaaaaaa-0000-4000-8000-000000000001', %L, %L, gen_random_uuid(), 'x', 'y', '{"name": "bad"}') $$,
    pg_temp.h(1, 'a'), pg_temp.h(1, 'a')),
  '23514', null, 'a malformed stamp in field_hlc is refused on insert');

-- 11c. Many weight keys fit: 170 habits, each stamped under "weights.<id>".
insert into public.goal (id, user_id, created_hlc, updated_hlc, device_id, name, type, weights, field_hlc)
select '22222222-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001',
  pg_temp.h(1, 'a'), pg_temp.h(1, 'a'), 'cccccccc-0000-4000-8000-00000000000a', 'Big', 'mixed',
  jsonb_object_agg(id, 1), jsonb_object_agg('weights.' || id, pg_temp.h(1, 'cccccccc-0000-4000-8000-00000000000a'))
from (select gen_random_uuid()::text as id from generate_series(1, 170)) g;
select cmp_ok(
  (select octet_length(field_hlc::text) from public.goal where name = 'Big'), '>', 16384,
  'a goal with 170 weighted habits stores a field_hlc larger than the old 16 KB cap');

-- 11d. Default settings stamped with the minimum HLC never overwrite an earlier edit.
update public.user_settings set timezone = 'Africa/Accra', updated_hlc = pg_temp.h(3, 'a'),
  field_hlc = jsonb_build_object('timezone', pg_temp.h(3, 'a'));
insert into public.user_settings (id, user_id, created_hlc, updated_hlc, device_id, timezone, field_hlc)
values ('aaaaaaaa-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001',
  '000000000000-0000-b', '000000000000-0000-b', 'cccccccc-0000-4000-8000-00000000000b', 'UTC',
  jsonb_build_object('timezone', '000000000000-0000-b'))
on conflict (id) do update set timezone = excluded.timezone, updated_hlc = excluded.updated_hlc,
  device_id = excluded.device_id, field_hlc = excluded.field_hlc;
select is((select timezone from public.user_settings), 'Africa/Accra', 'a fresh device''s default settings do not undo an edit from another device');

-- 11e. An update that merges nothing leaves server_updated_at alone.
set local session_replication_role = replica;
update public.habit set server_updated_at = now() - interval '40 days';
set local session_replication_role = origin;
update public.habit set name = name;
select cmp_ok((select server_updated_at from public.habit), '<', now() - interval '39 days',
  'a no-op update does not refresh server_updated_at');

-- 12. Purge removes old tombstones and a habit's check-ins, keeps the rest.
insert into public.checkin (id, user_id, created_hlc, updated_hlc, device_id, habit_id, local_date, action)
values (gen_random_uuid(), 'aaaaaaaa-0000-4000-8000-000000000001', pg_temp.h(1, 'a'), pg_temp.h(1, 'a'),
  gen_random_uuid(), '11111111-0000-4000-8000-000000000001', '2026-12-06', 'add');
set local session_replication_role = replica;
update public.habit set server_updated_at = now() - interval '31 days';
set local session_replication_role = origin;
select private.purge_tombstones();
select is(
  (select count(*)::int from public.habit where user_id = 'aaaaaaaa-0000-4000-8000-000000000001')
    + (select count(*)::int from public.checkin where user_id = 'aaaaaaaa-0000-4000-8000-000000000001'),
  0, 'purge removes a 31-day-old tombstone and its check-in');
select is(
  (select count(*)::int from public.goal where user_id = 'aaaaaaaa-0000-4000-8000-000000000001')
    + (select count(*)::int from public.user_settings where user_id = 'aaaaaaaa-0000-4000-8000-000000000001'),
  3, 'purge keeps live rows');

select is((select count(*)::int from cron.job where jobname = 'purge-tombstones'), 1, 'the daily purge job is scheduled');

select is(
  (select username from cron.job where jobname = 'purge-tombstones'),
  (select tableowner::text from pg_tables where schemaname = 'public' and tablename = 'habit'),
  'the purge job runs as the table owner, so it needs no SECURITY DEFINER');
select is((select prosecdef from pg_proc where proname = 'purge_tombstones'), false, 'purge_tombstones is not SECURITY DEFINER');

-- 13. Concurrent deletes: both devices deleted the row, the later stamp's value wins on every copy.
insert into public.habit (id, user_id, created_hlc, updated_hlc, device_id, name, icon, color, deleted_at, field_hlc)
values ('22222222-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001',
  pg_temp.h(1, 'a'), pg_temp.h(6, 'p'), 'cccccccc-0000-4000-8000-00000000000a',
  'Del', 'dumbbell', 'clay', '2026-12-06 10:00:00+00',
  jsonb_build_object('name', pg_temp.h(1, 'a'), 'deleted_at', pg_temp.h(6, 'p')));
update public.habit set deleted_at = '2026-12-06 11:00:00+00', updated_hlc = pg_temp.h(8, 'l'),
  device_id = 'cccccccc-0000-4000-8000-00000000000b',
  field_hlc = jsonb_build_object('deleted_at', pg_temp.h(8, 'l'))
where id = '22222222-0000-4000-8000-000000000002';
select results_eq(
  $$ select deleted_at, updated_hlc = pg_temp.h(8, 'l') collate "C", device_id::text,
            (field_hlc ->> 'deleted_at') = pg_temp.h(8, 'l') collate "C"
     from public.habit where id = '22222222-0000-4000-8000-000000000002' $$,
  $$ values ('2026-12-06 11:00:00+00'::timestamptz, true, 'cccccccc-0000-4000-8000-00000000000b', true) $$,
  'two deletes of one row converge on the later stamp: deleted_at, updated_hlc and device_id move with it'
);
update public.habit set deleted_at = '2026-12-06 09:00:00+00', updated_hlc = pg_temp.h(7, 'z'),
  field_hlc = jsonb_build_object('deleted_at', pg_temp.h(7, 'z'))
where id = '22222222-0000-4000-8000-000000000002';
select is(
  (select deleted_at from public.habit where id = '22222222-0000-4000-8000-000000000002'),
  '2026-12-06 11:00:00+00'::timestamptz, 'an earlier concurrent delete arriving later changes nothing');

-- 14. Order independence, the fixtures of merge.test.ts through the real trigger: the same two
-- concurrent edits applied in either order leave the same row.
insert into public.habit (id, user_id, created_hlc, updated_hlc, device_id, name, icon, color, field_hlc)
select x.id, 'aaaaaaaa-0000-4000-8000-000000000001', pg_temp.h(1, 'a'), pg_temp.h(1, 'a'),
  'cccccccc-0000-4000-8000-00000000000a', 'Workout', 'dumbbell', 'clay',
  jsonb_build_object('name', pg_temp.h(1, 'a'), 'icon', pg_temp.h(1, 'a'), 'color', pg_temp.h(1, 'a'), 'archived', pg_temp.h(1, 'a'), 'deleted_at', pg_temp.h(1, 'a'))
from (values ('33333333-0000-4000-8000-000000000001'::uuid), ('33333333-0000-4000-8000-000000000002'::uuid)) x(id);
create function pg_temp.edit_a(hid uuid) returns void language sql as $$
  update public.habit set name = 'Run', archived = true, updated_hlc = pg_temp.h(5, 'p'),
    device_id = 'cccccccc-0000-4000-8000-00000000000a',
    field_hlc = jsonb_build_object('name', pg_temp.h(5, 'p'), 'archived', pg_temp.h(5, 'p')) where id = hid $$;
create function pg_temp.edit_b(hid uuid) returns void language sql as $$
  update public.habit set color = 'sage', deleted_at = '2026-12-06 10:00:00+00', updated_hlc = pg_temp.h(6, 'l'),
    device_id = 'cccccccc-0000-4000-8000-00000000000b',
    field_hlc = jsonb_build_object('color', pg_temp.h(6, 'l'), 'deleted_at', pg_temp.h(6, 'l')) where id = hid $$;
select pg_temp.edit_a('33333333-0000-4000-8000-000000000001');
select pg_temp.edit_b('33333333-0000-4000-8000-000000000001');
select pg_temp.edit_b('33333333-0000-4000-8000-000000000002');
select pg_temp.edit_a('33333333-0000-4000-8000-000000000002');
select results_eq(
  $$ select name, color, archived, deleted_at, updated_hlc, device_id, field_hlc from public.habit where id = '33333333-0000-4000-8000-000000000001' $$,
  $$ select name, color, archived, deleted_at, updated_hlc, device_id, field_hlc from public.habit where id = '33333333-0000-4000-8000-000000000002' $$,
  'rename+archive against recolour+delete end on the same row in either order');
select results_eq(
  $$ select name, color, archived, deleted_at is not null, updated_hlc = pg_temp.h(6, 'l') collate "C" from public.habit where id = '33333333-0000-4000-8000-000000000001' $$,
  $$ values ('Run', 'sage', true, true, true) $$,
  'and that row has every field edit, the delete, and the newest updated_hlc');
select results_eq(
  $$ select field_hlc ->> 'name', field_hlc ->> 'color', field_hlc ->> 'archived', field_hlc ->> 'deleted_at' from public.habit where id = '33333333-0000-4000-8000-000000000001' $$,
  $$ values (pg_temp.h(5, 'p'), pg_temp.h(6, 'l'), pg_temp.h(5, 'p'), pg_temp.h(6, 'l')) $$,
  'field_hlc keeps the newest stamp per field');
select is(
  (select count(*)::int from public.habit where id in ('33333333-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000002') and name = 'Run' and color = 'sage'),
  2, 'both orders merged both edits');

select * from finish();
rollback;
