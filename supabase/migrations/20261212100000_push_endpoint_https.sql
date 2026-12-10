-- A push endpoint is a URL the scheduler sends to with a signed token, so only https is stored.
-- Rows already there that aren't https are tombstoned the way drop_subscription does (a server
-- stamp, the all-zero device), so the purge removes them later and no live row can break the check.
update public.push_subscription
set deleted_at = now(),
    updated_hlc = lpad(to_hex((extract(epoch from clock_timestamp()) * 1000)::bigint), 12, '0') || '-ffff-server',
    device_id = '00000000-0000-0000-0000-000000000000',
    field_hlc = field_hlc || jsonb_build_object(
      'deleted_at',
      lpad(to_hex((extract(epoch from clock_timestamp()) * 1000)::bigint), 12, '0') || '-ffff-server'
    )
where deleted_at is null and endpoint !~ '^https://';

alter table public.push_subscription
  add constraint push_subscription_endpoint_https check (endpoint ~ '^https://' or deleted_at is not null);

-- At most 10 live subscriptions a user: the scheduler sends to no more, and this stops a flood of rows.
create function private.cap_push_subscriptions() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.deleted_at is null
    and (select count(*) from public.push_subscription s
         where s.user_id = new.user_id and s.deleted_at is null and s.id <> new.id) >= 10 then
    raise exception 'too many push subscriptions' using errcode = '23514';
  end if;
  return new;
end;
$$;
grant execute on function private.cap_push_subscriptions() to authenticated, service_role;

-- Named to sort after push_subscription_merge, so a restore the merge rejects isn't counted.
create trigger push_subscription_zcap before insert or update of deleted_at on public.push_subscription
  for each row execute function private.cap_push_subscriptions();
