alter table private.reminder_sent add column device_id uuid;

create unique index reminder_sent_device_once
  on private.reminder_sent (user_id, device_id, kind, ref_id, local_date)
  where device_id is not null;

create or replace function public.claim_reminder(p_user uuid, p_subscription uuid, p_kind text, p_ref text, p_date date)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  with claimed as (
    insert into private.reminder_sent (user_id, subscription_id, kind, ref_id, local_date, device_id)
    select p_user, p_subscription, p_kind, p_ref, p_date,
      (select s.device_id from public.push_subscription s where s.id = p_subscription)
    on conflict do nothing
    returning 1
  )
  select exists (select 1 from claimed);
$$;
