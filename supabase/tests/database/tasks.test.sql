begin;
select plan(5);

insert into auth.users (id, instance_id, aud, role, email)
values ('aaaaaaaa-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@example.test');
delete from auth.users where id <> 'aaaaaaaa-0000-4000-8000-000000000001';

create function pg_temp.h(n int, node text) returns text language sql as
$$ select lpad(to_hex(1700000000000 + n * 1000), 12, '0') || '-0000-' || node $$;

-- A project that is purged (deleted over 30 days ago) takes its tasks with it; a task whose project
-- is live stays, and so does a young task whose project row may not have arrived yet.
insert into public.project (id, user_id, created_hlc, updated_hlc, device_id, name, deleted_at, field_hlc)
values ('33333333-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', pg_temp.h(1, 'a'), pg_temp.h(1, 'a'),
  'cccccccc-0000-4000-8000-00000000000a', 'Old', now() - interval '40 days', '{}'),
  ('33333333-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', pg_temp.h(1, 'a'), pg_temp.h(1, 'a'),
  'cccccccc-0000-4000-8000-00000000000a', 'Live', null, '{}');
insert into public.task (id, user_id, created_hlc, updated_hlc, device_id, title, project_id, field_hlc)
select ('44444444-0000-4000-8000-00000000000' || n)::uuid, 'aaaaaaaa-0000-4000-8000-000000000001', pg_temp.h(1, 'a'), pg_temp.h(1, 'a'),
  'cccccccc-0000-4000-8000-00000000000a', 'T' || n, p::uuid, '{}'
from (values (1, '33333333-0000-4000-8000-000000000001'), (2, '33333333-0000-4000-8000-000000000002'),
  (3, '33333333-0000-4000-8000-000000000001'), (4, '99999999-0000-4000-8000-000000000009')) v(n, p);
set local session_replication_role = replica;
update public.project set server_updated_at = now() - interval '40 days' where id = '33333333-0000-4000-8000-000000000001';
update public.task set server_updated_at = now() - interval '2 days' where title in ('T1', 'T2', 'T4');
set local session_replication_role = origin;
select private.purge_tombstones();
select is((select count(*)::int from public.project where id = '33333333-0000-4000-8000-000000000001'), 0, 'the old project is purged');
select is((select count(*)::int from public.task where title = 'T1'), 0, 'its old task goes with it');
select is((select count(*)::int from public.task where title = 'T3'), 1, 'a task made in the last day waits: it may be ahead of its project');
select is((select count(*)::int from public.task where title = 'T2'), 1, 'a task of a live project stays');
select is((select count(*)::int from public.task where title = 'T4'), 0, 'an old task whose project was never seen goes');

select * from finish();
rollback;
