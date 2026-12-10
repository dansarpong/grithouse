begin;
select plan(9);

insert into auth.users (id, instance_id, aud, role, email)
values ('aaaaaaaa-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@example.test');
-- Other accounts' rows (a dirty local database) would break the whole-table checks below; this is rolled back.
delete from auth.users where id <> 'aaaaaaaa-0000-4000-8000-000000000001';

create function pg_temp.h(n int, node text) returns text language sql as
$$ select lpad(to_hex(1700000000000 + n * 1000), 12, '0') || '-0000-' || node $$;

-- The key check is one field: salt, verifier and scheme travel together, never mixed from two devices.
insert into public.user_settings (id, user_id, created_hlc, updated_hlc, device_id, journal_key, field_hlc)
values ('aaaaaaaa-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001',
  pg_temp.h(1, 'a'), pg_temp.h(2, 'a'), 'cccccccc-0000-4000-8000-00000000000a',
  '{"salt":"sA","verifier":"vA","kdf":"pbkdf2-sha256:600000:1"}', jsonb_build_object('journal_key', pg_temp.h(2, 'a')));
update public.user_settings set journal_key = '{"salt":"sB","verifier":"vB","kdf":"pbkdf2-sha256:600000:1"}',
  updated_hlc = pg_temp.h(1, 'b'), field_hlc = jsonb_build_object('journal_key', pg_temp.h(1, 'b'));
select is((select (journal_key ->> 'salt') || (journal_key ->> 'verifier') from public.user_settings), 'sAvA',
  'an older key check does not replace a newer one, and never mixes with it');
select throws_ok(
  $$ update public.user_settings set journal_key = jsonb_build_object('salt', repeat('x', 3000)),
       updated_hlc = pg_temp.h(9, 'b'), field_hlc = jsonb_build_object('journal_key', pg_temp.h(9, 'b')) $$,
  '23514', null, 'the key check is capped at 2 KB');

-- A kept version (conflict_of set) is an ordinary row, pushed by every device that found the conflict
-- under one derived id: the second push merges into the first and leaves one row.
insert into public.journal_entry (id, user_id, created_hlc, updated_hlc, device_id, local_date, body, enc, conflict_of, field_hlc)
values ('44444444-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001',
  pg_temp.h(5, 'a'), pg_temp.h(5, 'a'), 'cccccccc-0000-4000-8000-00000000000a', '2026-12-06',
  'cipher-kept', '{"scheme":"aes-256-gcm:1","iv":"i","aid":"e1","vv":{"p":1}}', '33333333-0000-4000-8000-000000000001',
  jsonb_build_object('body', pg_temp.h(5, 'a'), 'enc', pg_temp.h(5, 'a'), 'conflict_of', pg_temp.h(5, 'a'), 'local_date', pg_temp.h(5, 'a'), 'tags', pg_temp.h(5, 'a')));
select lives_ok(
  $$ insert into public.journal_entry (id, user_id, created_hlc, updated_hlc, device_id, local_date, body, enc, conflict_of, field_hlc)
     values ('44444444-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001',
       '018f00000000-0000-b', '018f00000000-0000-b', 'cccccccc-0000-4000-8000-00000000000b', '2026-12-06',
       'cipher-kept', '{"scheme":"aes-256-gcm:1","iv":"i","aid":"e1","vv":{"p":1}}', '33333333-0000-4000-8000-000000000001',
       jsonb_build_object('body', '018f00000000-0000-b'))
     on conflict (id) do update set body = excluded.body, enc = excluded.enc, conflict_of = excluded.conflict_of,
       updated_hlc = excluded.updated_hlc, device_id = excluded.device_id, field_hlc = excluded.field_hlc $$,
  'a second device pushes the same kept version');
select is((select count(*)::int from public.journal_entry), 1, 'one kept row, not one per device');
select is((select conflict_of::text from public.journal_entry), '33333333-0000-4000-8000-000000000001',
  'the kept version points at its entry');

-- The ciphertext column is capped, so a text too long to store fails here and not in a retry loop.
select throws_ok(
  $$ insert into public.journal_entry (id, user_id, created_hlc, updated_hlc, device_id, local_date, body)
     values (gen_random_uuid(), 'aaaaaaaa-0000-4000-8000-000000000001', '018f00000000-0000-a', '018f00000000-0000-a',
       gen_random_uuid(), '2026-12-06', repeat('x', 500001)) $$,
  '23514', null, 'a ciphertext over 500,000 characters is refused');
select throws_ok(
  $$ insert into public.journal_entry (id, user_id, created_hlc, updated_hlc, device_id, local_date, body, tags)
     values (gen_random_uuid(), 'aaaaaaaa-0000-4000-8000-000000000001', '018f00000000-0000-a', '018f00000000-0000-a',
       gen_random_uuid(), '2026-12-06', 'c', array(select 't' || i from generate_series(1, 51) i)) $$,
  '23514', null, 'more than 50 tags is refused');

-- Erase and edit race: body, enc and tags are one group, so the newer stamp takes all three.
insert into public.journal_entry (id, user_id, created_hlc, updated_hlc, device_id, local_date, body, enc, tags, field_hlc)
values ('44444444-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001',
  pg_temp.h(1, 'a'), pg_temp.h(1, 'a'), 'cccccccc-0000-4000-8000-00000000000a', '2026-12-06',
  'cipher-old', '{"iv":"i"}', '{}', jsonb_build_object('body', pg_temp.h(1, 'a'), 'enc', pg_temp.h(1, 'a'), 'tags', pg_temp.h(1, 'a')));
update public.journal_entry set body = '', enc = '{}', tags = array['erased'], updated_hlc = pg_temp.h(3, 'a'),
  field_hlc = jsonb_build_object('body', pg_temp.h(3, 'a'), 'enc', pg_temp.h(3, 'a'), 'tags', pg_temp.h(3, 'a'))
where id = '44444444-0000-4000-8000-000000000002';
update public.journal_entry set body = 'cipher-edit', enc = '{"iv":"j"}', tags = '{}', updated_hlc = pg_temp.h(2, 'b'),
  field_hlc = jsonb_build_object('body', pg_temp.h(2, 'b'), 'enc', pg_temp.h(2, 'b'))
where id = '44444444-0000-4000-8000-000000000002';
select is((select body || array_to_string(tags, ',') from public.journal_entry where id = '44444444-0000-4000-8000-000000000002'), 'erased',
  'an edit stamped before the erase leaves it whole');
update public.journal_entry set body = 'cipher-new', enc = '{"iv":"k"}', tags = '{}', updated_hlc = pg_temp.h(4, 'b'),
  field_hlc = jsonb_build_object('body', pg_temp.h(4, 'b'), 'enc', pg_temp.h(4, 'b'))
where id = '44444444-0000-4000-8000-000000000002';
select is((select body || cardinality(tags)::text from public.journal_entry where id = '44444444-0000-4000-8000-000000000002'), 'cipher-new0',
  'an edit stamped after the erase takes its ciphertext and the empty tags together');

select * from finish();
rollback;
