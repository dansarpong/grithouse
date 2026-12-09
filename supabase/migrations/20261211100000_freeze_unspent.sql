-- Undo on a spent freeze is a new append-only row, not a delete: kind 'unspent' covers the same day.
alter table public.freeze_event drop constraint freeze_event_kind_check;
alter table public.freeze_event add constraint freeze_event_kind_check
  check (kind in ('earned', 'spent', 'unspent'));
