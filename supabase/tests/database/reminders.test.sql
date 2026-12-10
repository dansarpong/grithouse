begin;
select plan(27);

insert into auth.users (id, instance_id, aud, role, email)
values ('aaaaaaaa-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@example.test');
-- Other accounts' rows (a dirty local database) would break the whole-table checks below; this is rolled back.
delete from auth.users where id <> 'aaaaaaaa-0000-4000-8000-000000000001';

insert into public.push_subscription (id, user_id, created_hlc, updated_hlc, device_id, endpoint, p256dh, auth, timezone)
values ('55555555-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001',
  '018f00000000-0000-a', '018f00000000-0000-a', gen_random_uuid(), 'https://push.example.test/1', 'k', 'a', 'Africa/Accra');

-- The subscription keeps the device's time zone, and a blank or oversized one is refused.
select is((select timezone from public.push_subscription), 'Africa/Accra', 'the device time zone is stored');
select throws_ok(
  $$insert into public.push_subscription (id, user_id, created_hlc, updated_hlc, device_id, endpoint, p256dh, auth, timezone)
    values (gen_random_uuid(), 'aaaaaaaa-0000-4000-8000-000000000001', '018f00000000-0000-a', '018f00000000-0000-a', gen_random_uuid(), 'https://push.example.test/2', 'k', 'a', '')$$,
  '23514', null, 'an empty time zone is refused');

-- Only https endpoints are stored: the scheduler sends to the URL with a signed token.
select throws_ok(
  $$insert into public.push_subscription (id, user_id, created_hlc, updated_hlc, device_id, endpoint, p256dh, auth, timezone)
    values (gen_random_uuid(), 'aaaaaaaa-0000-4000-8000-000000000001', '018f00000000-0000-a', '018f00000000-0000-a', gen_random_uuid(), 'http://push.example.test/3', 'k', 'a', 'UTC')$$,
  '23514', null, 'a plain http endpoint is refused');
select throws_ok(
  $$insert into public.push_subscription (id, user_id, created_hlc, updated_hlc, device_id, endpoint, p256dh, auth, timezone)
    values (gen_random_uuid(), 'aaaaaaaa-0000-4000-8000-000000000001', '018f00000000-0000-a', '018f00000000-0000-a', gen_random_uuid(), 'file:///etc/passwd', 'k', 'a', 'UTC')$$,
  '23514', null, 'a non-web endpoint is refused');

-- The Sunday review time defaults to 19:00 and only takes a real time of day; a subscription starts with no last-seen day.
insert into public.user_settings (id, user_id, created_hlc, updated_hlc, device_id)
values ('aaaaaaaa-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', '018f00000000-0000-a', '018f00000000-0000-a', gen_random_uuid());
select is((select sunday_nudge_time from public.user_settings), '19:00', 'the Sunday review time defaults to 19:00');
select lives_ok($$update public.user_settings set sunday_nudge_time = '07:05'$$, 'a real time of day is accepted');
insert into auth.users (id, instance_id, aud, role, email)
values ('aaaaaaaa-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b@example.test');
select throws_ok(
  $$insert into public.user_settings (id, user_id, created_hlc, updated_hlc, device_id, sunday_nudge_time)
    values ('aaaaaaaa-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000002', '018f00000000-0000-a', '018f00000000-0000-a', gen_random_uuid(), '24:00')$$,
  '23514', null, 'an hour past 23 is refused');
select is((select last_seen_on from public.push_subscription), null, 'a subscription has no last-seen day until the app records one');

-- The ledger: the first claim wins, a repeat for the same device, kind, habit and day does not.
select is(public.claim_reminder('aaaaaaaa-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001', 'habit', 'h1', '2026-12-09'), true, 'the first claim wins');
select is(public.claim_reminder('aaaaaaaa-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001', 'habit', 'h1', '2026-12-09'), false, 'a second claim for the same day is refused');
select is(public.claim_reminder('aaaaaaaa-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001', 'habit', 'h1', '2026-12-10'), true, 'the next day is a new claim');
select is(public.claim_reminder('aaaaaaaa-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000002', 'habit', 'h1', '2026-12-09'), true, 'another device has its own claim');
select is(public.claim_reminder('aaaaaaaa-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001', 'sunday', 'sunday', '2026-12-09'), true, 'the Sunday nudge is its own claim');

-- A fresh subscription on the same device (the old one was dropped and registered again) counts as already reminded that day.
insert into public.push_subscription (id, user_id, created_hlc, updated_hlc, device_id, endpoint, p256dh, auth, timezone)
select '55555555-0000-4000-8000-000000000003', user_id, created_hlc, updated_hlc, device_id, 'https://push.example.test/re', 'k', 'a', timezone
from public.push_subscription where id = '55555555-0000-4000-8000-000000000001';
select is(public.claim_reminder('aaaaaaaa-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000003', 'habit', 'h1', '2026-12-09'), false, 'a re-registered subscription on the same device is already reminded that day');
delete from public.push_subscription where id = '55555555-0000-4000-8000-000000000003';
select throws_ok(
  $$select public.claim_reminder('aaaaaaaa-0000-4000-8000-000000000001', gen_random_uuid(), 'other', 'x', '2026-12-09')$$,
  '23514', null, 'an unknown kind is refused');

-- Only the service role reaches the scheduler's calls; the API roles don't, and the ledger isn't exposed.
select is(
  (select bool_or(has_function_privilege(r, 'public.claim_reminder(uuid,uuid,text,text,date)', 'execute') or has_function_privilege(r, 'public.drop_subscription(uuid)', 'execute'))
   from unnest(array['anon', 'authenticated']) r),
  false, 'anon and authenticated cannot run the scheduler calls');
select is(has_table_privilege('authenticated', 'private.reminder_sent', 'select'), false, 'the ledger is closed to signed-in users');

-- A dead subscription is tombstoned with a server stamp, so an old edit from a device can't undo it.
select public.drop_subscription('55555555-0000-4000-8000-000000000001');
select isnt((select deleted_at from public.push_subscription), null, 'a dropped subscription is deleted');
update public.push_subscription set deleted_at = null, label = 'late edit',
  updated_hlc = '018f00000001-0000-a',
  field_hlc = '{"deleted_at":"018f00000001-0000-a","label":"018f00000001-0000-a"}'
where id = '55555555-0000-4000-8000-000000000001';
select isnt((select deleted_at from public.push_subscription), null, 'a restore stamped before the drop does not win');

-- A legacy http row made before the https check is tombstoned by the migration's backfill, and the scheduler can still drop it.
alter table public.push_subscription drop constraint push_subscription_endpoint_https;
insert into public.push_subscription (id, user_id, created_hlc, updated_hlc, device_id, endpoint, p256dh, auth, timezone)
values ('55555555-0000-4000-8000-000000000010', 'aaaaaaaa-0000-4000-8000-000000000001', '018f00000000-0000-a', '018f00000000-0000-a', gen_random_uuid(), 'http://push.example.test/legacy', 'k', 'a', 'UTC');
update public.push_subscription
set deleted_at = now(),
    updated_hlc = lpad(to_hex((extract(epoch from clock_timestamp()) * 1000)::bigint), 12, '0') || '-ffff-server',
    device_id = '00000000-0000-0000-0000-000000000000',
    field_hlc = field_hlc || jsonb_build_object('deleted_at', lpad(to_hex((extract(epoch from clock_timestamp()) * 1000)::bigint), 12, '0') || '-ffff-server')
where deleted_at is null and endpoint !~ '^https://';
alter table public.push_subscription
  add constraint push_subscription_endpoint_https check (endpoint ~ '^https://' or deleted_at is not null);
select isnt((select deleted_at from public.push_subscription where id = '55555555-0000-4000-8000-000000000010'), null, 'the backfill tombstones a legacy http row');
select lives_ok($$select public.drop_subscription('55555555-0000-4000-8000-000000000010')$$, 'dropping a legacy http row does not raise');
select throws_ok(
  $$update public.push_subscription set deleted_at = null, endpoint = 'http://push.example.test/again',
      updated_hlc = lpad(to_hex((extract(epoch from clock_timestamp()) * 1000)::bigint + 5000), 12, '0') || '-ffff-zz',
      field_hlc = jsonb_build_object('deleted_at', lpad(to_hex((extract(epoch from clock_timestamp()) * 1000)::bigint + 5000), 12, '0') || '-ffff-zz', 'endpoint', lpad(to_hex((extract(epoch from clock_timestamp()) * 1000)::bigint + 5000), 12, '0') || '-ffff-zz')
    where id = '55555555-0000-4000-8000-000000000010'$$,
  '23514', null, 'a live row can not be made http');

-- At most 10 live subscriptions a user.
insert into public.push_subscription (id, user_id, created_hlc, updated_hlc, device_id, endpoint, p256dh, auth, timezone)
select gen_random_uuid(), 'aaaaaaaa-0000-4000-8000-000000000001', '018f00000000-0000-a', '018f00000000-0000-a', gen_random_uuid(), 'https://push.example.test/n' || n, 'k', 'a', 'UTC'
from generate_series(1, 10) n;
select is((select count(*) from public.push_subscription where deleted_at is null), 10::bigint, 'ten live subscriptions are accepted');
select throws_ok(
  $$insert into public.push_subscription (id, user_id, created_hlc, updated_hlc, device_id, endpoint, p256dh, auth, timezone)
    values (gen_random_uuid(), 'aaaaaaaa-0000-4000-8000-000000000001', '018f00000000-0000-a', '018f00000000-0000-a', gen_random_uuid(), 'https://push.example.test/eleven', 'k', 'a', 'UTC')$$,
  '23514', null, 'an eleventh live subscription is refused');

-- A tombstoned row can't be restored past the limit either.
insert into public.push_subscription (id, user_id, created_hlc, updated_hlc, device_id, endpoint, p256dh, auth, timezone, deleted_at)
values ('55555555-0000-4000-8000-000000000020', 'aaaaaaaa-0000-4000-8000-000000000001', '018f00000000-0000-a', '018f00000000-0000-a', gen_random_uuid(), 'https://push.example.test/dead', 'k', 'a', 'UTC', now());
select throws_ok(
  $$update public.push_subscription set deleted_at = null,
      updated_hlc = lpad(to_hex((extract(epoch from clock_timestamp()) * 1000)::bigint + 5000), 12, '0') || '-ffff-zz',
      field_hlc = jsonb_build_object('deleted_at', lpad(to_hex((extract(epoch from clock_timestamp()) * 1000)::bigint + 5000), 12, '0') || '-ffff-zz')
    where id = '55555555-0000-4000-8000-000000000020'$$,
  '23514', null, 'restoring a tombstoned row past ten live ones is refused');
select isnt((select deleted_at from public.push_subscription where id = '55555555-0000-4000-8000-000000000020'), null, 'the refused restore leaves it deleted');

-- The ledger forgets old days.
update private.reminder_sent set sent_at = now() - interval '15 days' where local_date = '2026-12-09';
select is(private.purge_reminder_log(), 3, 'entries older than 14 days are purged');

select * from finish();
rollback;
