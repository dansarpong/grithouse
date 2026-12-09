-- M9 reminders: a device's time zone on its push subscription, the sent-ledger that makes a
-- reminder go out at most once, and the two calls the scheduler (a Cloudflare Worker with the
-- service role) makes. Habit reminder times and the Sunday switch already exist (init schema).

alter table public.push_subscription
  add column timezone text not null default 'UTC' check (char_length(timezone) between 1 and 64);
alter table public.push_subscription alter column timezone drop default;

-- One row per reminder sent to a device. The primary key is the "at most once": the scheduler
-- claims a reminder here before it sends, and a second claim for the same device, kind, habit and
-- local day inserts nothing. Not exposed through the API (private schema); only the functions below reach it.
create table private.reminder_sent (
  subscription_id uuid not null,
  kind text not null check (kind in ('habit', 'sunday')),
  ref_id text not null check (char_length(ref_id) <= 64),
  local_date date not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  sent_at timestamptz not null default now(),
  primary key (subscription_id, kind, ref_id, local_date)
);
create index reminder_sent_sent_at_idx on private.reminder_sent (sent_at);
alter table private.reminder_sent enable row level security;
grant select, insert, delete on private.reminder_sent to service_role;

create function public.claim_reminder(p_user uuid, p_subscription uuid, p_kind text, p_ref text, p_date date)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  with claimed as (
    insert into private.reminder_sent (user_id, subscription_id, kind, ref_id, local_date)
    values (p_user, p_subscription, p_kind, p_ref, p_date)
    on conflict do nothing
    returning 1
  )
  select exists (select 1 from claimed);
$$;

-- A subscription the push service reported gone (404 or 410): tombstoned with a server stamp, so
-- every device sees it on its next pull and the merge rules treat it like any delete. A device that
-- still holds the browser's subscription registers it again under a new id.
create function public.drop_subscription(p_id uuid) returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  stamp text := lpad(to_hex((extract(epoch from clock_timestamp()) * 1000)::bigint), 12, '0') || '-ffff-server';
begin
  update public.push_subscription
  set deleted_at = now(),
      updated_hlc = stamp,
      device_id = '00000000-0000-0000-0000-000000000000',
      field_hlc = field_hlc || jsonb_build_object('deleted_at', stamp)
  where id = p_id and deleted_at is null;
end;
$$;

revoke execute on function public.claim_reminder(uuid, uuid, text, text, date) from public, anon, authenticated;
grant execute on function public.claim_reminder(uuid, uuid, text, text, date) to service_role;
revoke execute on function public.drop_subscription(uuid) from public, anon, authenticated;
grant execute on function public.drop_subscription(uuid) to service_role;

-- The ledger only has to remember the days a reminder can still be due.
create function private.purge_reminder_log() returns integer
language plpgsql
set search_path = ''
as $$
declare n integer;
begin
  delete from private.reminder_sent where sent_at < now() - interval '14 days';
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function private.purge_reminder_log() from public, anon, authenticated;

-- Daily at 03:23 UTC. cron.schedule replaces a job with the same name.
select cron.schedule('purge-reminder-log', '23 3 * * *', 'select private.purge_reminder_log()');
