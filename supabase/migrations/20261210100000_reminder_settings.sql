-- M9 reminders screen: the Sunday review time is editable, and a device's subscription records
-- the day its app last opened (the "Last seen" line of Devices that get reminders).

alter table public.user_settings
  add column sunday_nudge_time text not null default '19:00'
    check (sunday_nudge_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');

alter table public.push_subscription
  add column last_seen_on date;
