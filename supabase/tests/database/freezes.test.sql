begin;
select plan(4);

insert into auth.users (id, instance_id, aud, role, email)
values ('aaaaaaaa-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@example.test');
-- Other accounts' rows (a dirty local database) would break the whole-table checks below; this is rolled back.
delete from auth.users where id <> 'aaaaaaaa-0000-4000-8000-000000000001';

-- Spent, earned and the Undo row all store; the day each covers is kept.
insert into public.freeze_event (id, user_id, created_hlc, updated_hlc, device_id, kind, local_date, covers_date)
values
  ('66666666-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', '018f00000000-0000-a', '018f00000000-0000-a', gen_random_uuid(), 'earned', '2026-12-07', '2026-11-30'),
  ('66666666-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', '018f00000001-0000-a', '018f00000001-0000-a', gen_random_uuid(), 'spent', '2026-12-09', '2026-12-04');
select lives_ok(
  $$insert into public.freeze_event (id, user_id, created_hlc, updated_hlc, device_id, kind, local_date, covers_date)
    values ('66666666-0000-4000-8000-000000000003', 'aaaaaaaa-0000-4000-8000-000000000001', '018f00000002-0000-a', '018f00000002-0000-a', gen_random_uuid(), 'unspent', '2026-12-09', '2026-12-04')$$,
  'an Undo is a new unspent row');
select is((select count(*)::int from public.freeze_event), 3, 'every event is kept');
select is((select covers_date from public.freeze_event where kind = 'earned'), '2026-11-30'::date, 'an earn names the week it came from');
select throws_ok(
  $$insert into public.freeze_event (id, user_id, created_hlc, updated_hlc, device_id, kind, local_date)
    values (gen_random_uuid(), 'aaaaaaaa-0000-4000-8000-000000000001', '018f00000003-0000-a', '018f00000003-0000-a', gen_random_uuid(), 'refunded', '2026-12-09')$$,
  '23514', null, 'an unknown kind is refused');

select * from finish();
rollback;
