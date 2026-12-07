-- A restored habit makes its schedule versions and check-ins pullable again.
--
-- They are append-only and older than the tombstone, so their server_updated_at is behind every
-- device's pull cursor: a device that purged them (30 days after it saw the delete) would get the
-- habit back with no children. When a merge takes habit.deleted_at from set to null, touch the
-- children's server_updated_at so every device pulls them again.
--
-- SECURITY DEFINER because the append-only tables give `authenticated` no UPDATE; it only ever
-- touches rows of the same user and habit as the row being restored. Goals have no append-only
-- children (links are mutable rows), so a parent added later only needs this if it gets some.

create function private.touch_children_on_restore() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.deleted_at is not null and new.deleted_at is null then
    update public.habit_schedule set server_updated_at = now()
      where habit_id = new.id and user_id = new.user_id;
    update public.checkin set server_updated_at = now()
      where habit_id = new.id and user_id = new.user_id;
  end if;
  return new;
end;
$$;

revoke execute on function private.touch_children_on_restore() from public, anon, authenticated;

-- AFTER, so it sees the row merge_mutable settled on.
create trigger habit_restore_touch after update on public.habit
  for each row execute function private.touch_children_on_restore();
