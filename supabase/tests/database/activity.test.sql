begin;
select plan(5);

insert into auth.users (id, instance_id, aud, role, email)
values ('aaaaaaaa-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@example.test');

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

select * from finish();
rollback;
