-- GritHouse schema: every entity from the plan's data model, Phase 2 included.
--
-- Every row carries the sync envelope: UUIDv7 id made on the device, user_id,
-- HLC stamps for creation and last change, the device id and a deleted_at
-- tombstone (no hard deletes by clients; a server job purges after 30 days).
-- HLC columns are COLLATE "C" so that text order is the HLC order.
-- Synced tables deliberately have no foreign keys to each other: records made
-- offline can arrive out of order. Derived values (goal progress, XP, levels,
-- area scores) are never stored.

create function public.touch_server_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.server_updated_at := now();
  return new;
end;
$$;

create table public.user_settings (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_hlc text collate "C" not null check (created_hlc ~ '^[0-9a-f]{12}-[0-9a-f]{4}-.+$'),
  updated_hlc text collate "C" not null check (updated_hlc ~ '^[0-9a-f]{12}-[0-9a-f]{4}-.+$'),
  device_id uuid not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  field_hlc jsonb not null default '{}',
  timezone text not null default 'UTC',
  week_start smallint not null default 1 check (week_start between 1 and 7),
  game_intensity text not null default 'subtle' check (game_intensity in ('off','subtle','full')),
  xp_experiment_group text check (xp_experiment_group in ('game','control')),
  hub_name text,
  celebrations boolean not null default true,
  haptics boolean not null default true,
  prefs jsonb not null default '{}',
  unique (user_id)
);

create index user_settings_pull_idx on public.user_settings (user_id, updated_hlc);
create index user_settings_server_idx on public.user_settings (user_id, server_updated_at);
create index user_settings_purge_idx on public.user_settings (deleted_at) where deleted_at is not null;
create trigger user_settings_touch before insert or update on public.user_settings
  for each row execute function public.touch_server_updated_at();
alter table public.user_settings enable row level security;
revoke all on public.user_settings from anon;
create policy user_settings_select_own on public.user_settings for select to authenticated
  using (user_id = (select auth.uid()));
create policy user_settings_insert_own on public.user_settings for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy user_settings_update_own on public.user_settings for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.area (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_hlc text collate "C" not null check (created_hlc ~ '^[0-9a-f]{12}-[0-9a-f]{4}-.+$'),
  updated_hlc text collate "C" not null check (updated_hlc ~ '^[0-9a-f]{12}-[0-9a-f]{4}-.+$'),
  device_id uuid not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  field_hlc jsonb not null default '{}',
  name text not null,
  icon text not null,
  sort_order integer not null default 0
);

create index area_pull_idx on public.area (user_id, updated_hlc);
create index area_server_idx on public.area (user_id, server_updated_at);
create index area_purge_idx on public.area (deleted_at) where deleted_at is not null;
create trigger area_touch before insert or update on public.area
  for each row execute function public.touch_server_updated_at();
alter table public.area enable row level security;
revoke all on public.area from anon;
create policy area_select_own on public.area for select to authenticated
  using (user_id = (select auth.uid()));
create policy area_insert_own on public.area for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy area_update_own on public.area for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.goal (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_hlc text collate "C" not null check (created_hlc ~ '^[0-9a-f]{12}-[0-9a-f]{4}-.+$'),
  updated_hlc text collate "C" not null check (updated_hlc ~ '^[0-9a-f]{12}-[0-9a-f]{4}-.+$'),
  device_id uuid not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  field_hlc jsonb not null default '{}',
  name text not null,
  area_id uuid,
  type text not null check (type in ('total','consistency','amount','streak','mixed')),
  target numeric not null default 0 check (target >= 0),
  unit text,
  starts_on date,
  ends_on date,
  status text not null default 'not_started' check (status in ('not_started','in_progress','achieved','dropped')),
  weights jsonb not null default '{}'
);

create index goal_pull_idx on public.goal (user_id, updated_hlc);
create index goal_server_idx on public.goal (user_id, server_updated_at);
create index goal_purge_idx on public.goal (deleted_at) where deleted_at is not null;
create index goal_status_idx on public.goal (user_id, status);
create trigger goal_touch before insert or update on public.goal
  for each row execute function public.touch_server_updated_at();
alter table public.goal enable row level security;
revoke all on public.goal from anon;
create policy goal_select_own on public.goal for select to authenticated
  using (user_id = (select auth.uid()));
create policy goal_insert_own on public.goal for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy goal_update_own on public.goal for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.habit (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_hlc text collate "C" not null check (created_hlc ~ '^[0-9a-f]{12}-[0-9a-f]{4}-.+$'),
  updated_hlc text collate "C" not null check (updated_hlc ~ '^[0-9a-f]{12}-[0-9a-f]{4}-.+$'),
  device_id uuid not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  field_hlc jsonb not null default '{}',
  name text not null,
  icon text not null,
  color text not null,
  kind text not null default 'yes_no' check (kind in ('yes_no','quantity')),
  unit text,
  archived boolean not null default false,
  when_cue text,
  area_id uuid,
  sort_order integer not null default 0
);

create index habit_pull_idx on public.habit (user_id, updated_hlc);
create index habit_server_idx on public.habit (user_id, server_updated_at);
create index habit_purge_idx on public.habit (deleted_at) where deleted_at is not null;
create index habit_sort_order_idx on public.habit (user_id, sort_order);
create trigger habit_touch before insert or update on public.habit
  for each row execute function public.touch_server_updated_at();
alter table public.habit enable row level security;
revoke all on public.habit from anon;
create policy habit_select_own on public.habit for select to authenticated
  using (user_id = (select auth.uid()));
create policy habit_insert_own on public.habit for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy habit_update_own on public.habit for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.habit_schedule (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_hlc text collate "C" not null check (created_hlc ~ '^[0-9a-f]{12}-[0-9a-f]{4}-.+$'),
  updated_hlc text collate "C" not null check (updated_hlc ~ '^[0-9a-f]{12}-[0-9a-f]{4}-.+$'),
  device_id uuid not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  habit_id uuid not null,
  effective_from date not null,
  rule text not null check (rule in ('daily','times_per_week','set_days')),
  times_per_week smallint check (times_per_week between 1 and 7),
  days smallint[] check (days <@ array[1,2,3,4,5,6,7]::smallint[]),
  quantity_target numeric,
  check ((rule = 'times_per_week') = (times_per_week is not null)),
  check ((rule = 'set_days') = (days is not null))
);

create index habit_schedule_pull_idx on public.habit_schedule (user_id, updated_hlc);
create index habit_schedule_server_idx on public.habit_schedule (user_id, server_updated_at);
create index habit_schedule_purge_idx on public.habit_schedule (deleted_at) where deleted_at is not null;
create index habit_schedule_habit_id_effective_from_idx on public.habit_schedule (user_id, habit_id, effective_from);
create trigger habit_schedule_touch before insert or update on public.habit_schedule
  for each row execute function public.touch_server_updated_at();
alter table public.habit_schedule enable row level security;
revoke all on public.habit_schedule from anon;
create policy habit_schedule_select_own on public.habit_schedule for select to authenticated
  using (user_id = (select auth.uid()));
create policy habit_schedule_insert_own on public.habit_schedule for insert to authenticated
  with check (user_id = (select auth.uid()));

create table public.habit_goal_link (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_hlc text collate "C" not null check (created_hlc ~ '^[0-9a-f]{12}-[0-9a-f]{4}-.+$'),
  updated_hlc text collate "C" not null check (updated_hlc ~ '^[0-9a-f]{12}-[0-9a-f]{4}-.+$'),
  device_id uuid not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  field_hlc jsonb not null default '{}',
  habit_id uuid not null,
  goal_id uuid not null,
  weight numeric not null default 1 check (weight >= 0),
  linked_on date not null,
  unlinked_on date
);

create index habit_goal_link_pull_idx on public.habit_goal_link (user_id, updated_hlc);
create index habit_goal_link_server_idx on public.habit_goal_link (user_id, server_updated_at);
create index habit_goal_link_purge_idx on public.habit_goal_link (deleted_at) where deleted_at is not null;
create index habit_goal_link_habit_id_idx on public.habit_goal_link (user_id, habit_id);
create index habit_goal_link_goal_id_idx on public.habit_goal_link (user_id, goal_id);
create trigger habit_goal_link_touch before insert or update on public.habit_goal_link
  for each row execute function public.touch_server_updated_at();
alter table public.habit_goal_link enable row level security;
revoke all on public.habit_goal_link from anon;
create policy habit_goal_link_select_own on public.habit_goal_link for select to authenticated
  using (user_id = (select auth.uid()));
create policy habit_goal_link_insert_own on public.habit_goal_link for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy habit_goal_link_update_own on public.habit_goal_link for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.checkin (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_hlc text collate "C" not null check (created_hlc ~ '^[0-9a-f]{12}-[0-9a-f]{4}-.+$'),
  updated_hlc text collate "C" not null check (updated_hlc ~ '^[0-9a-f]{12}-[0-9a-f]{4}-.+$'),
  device_id uuid not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  habit_id uuid not null,
  local_date date not null,
  value numeric not null default 1,
  action text not null check (action in ('add','remove'))
);

create index checkin_pull_idx on public.checkin (user_id, updated_hlc);
create index checkin_server_idx on public.checkin (user_id, server_updated_at);
create index checkin_purge_idx on public.checkin (deleted_at) where deleted_at is not null;
create index checkin_habit_id_local_date_idx on public.checkin (user_id, habit_id, local_date);
create index checkin_local_date_idx on public.checkin (user_id, local_date);
create trigger checkin_touch before insert or update on public.checkin
  for each row execute function public.touch_server_updated_at();
alter table public.checkin enable row level security;
revoke all on public.checkin from anon;
create policy checkin_select_own on public.checkin for select to authenticated
  using (user_id = (select auth.uid()));
create policy checkin_insert_own on public.checkin for insert to authenticated
  with check (user_id = (select auth.uid()));

create table public.mood_checkin (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_hlc text collate "C" not null check (created_hlc ~ '^[0-9a-f]{12}-[0-9a-f]{4}-.+$'),
  updated_hlc text collate "C" not null check (updated_hlc ~ '^[0-9a-f]{12}-[0-9a-f]{4}-.+$'),
  device_id uuid not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  local_date date not null,
  mood smallint check (mood between 1 and 5),
  energy smallint check (energy between 1 and 5)
);

create index mood_checkin_pull_idx on public.mood_checkin (user_id, updated_hlc);
create index mood_checkin_server_idx on public.mood_checkin (user_id, server_updated_at);
create index mood_checkin_purge_idx on public.mood_checkin (deleted_at) where deleted_at is not null;
create index mood_checkin_local_date_idx on public.mood_checkin (user_id, local_date);
create trigger mood_checkin_touch before insert or update on public.mood_checkin
  for each row execute function public.touch_server_updated_at();
alter table public.mood_checkin enable row level security;
revoke all on public.mood_checkin from anon;
create policy mood_checkin_select_own on public.mood_checkin for select to authenticated
  using (user_id = (select auth.uid()));
create policy mood_checkin_insert_own on public.mood_checkin for insert to authenticated
  with check (user_id = (select auth.uid()));

create table public.journal_entry (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_hlc text collate "C" not null check (created_hlc ~ '^[0-9a-f]{12}-[0-9a-f]{4}-.+$'),
  updated_hlc text collate "C" not null check (updated_hlc ~ '^[0-9a-f]{12}-[0-9a-f]{4}-.+$'),
  device_id uuid not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  field_hlc jsonb not null default '{}',
  local_date date not null,
  body text not null,
  enc jsonb not null default '{}',
  tags text[] not null default '{}',
  conflict_of uuid
);

create index journal_entry_pull_idx on public.journal_entry (user_id, updated_hlc);
create index journal_entry_server_idx on public.journal_entry (user_id, server_updated_at);
create index journal_entry_purge_idx on public.journal_entry (deleted_at) where deleted_at is not null;
create index journal_entry_local_date_idx on public.journal_entry (user_id, local_date);
create trigger journal_entry_touch before insert or update on public.journal_entry
  for each row execute function public.touch_server_updated_at();
alter table public.journal_entry enable row level security;
revoke all on public.journal_entry from anon;
create policy journal_entry_select_own on public.journal_entry for select to authenticated
  using (user_id = (select auth.uid()));
create policy journal_entry_insert_own on public.journal_entry for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy journal_entry_update_own on public.journal_entry for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.freeze_event (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_hlc text collate "C" not null check (created_hlc ~ '^[0-9a-f]{12}-[0-9a-f]{4}-.+$'),
  updated_hlc text collate "C" not null check (updated_hlc ~ '^[0-9a-f]{12}-[0-9a-f]{4}-.+$'),
  device_id uuid not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  kind text not null check (kind in ('earned','spent')),
  local_date date not null,
  covers_date date
);

create index freeze_event_pull_idx on public.freeze_event (user_id, updated_hlc);
create index freeze_event_server_idx on public.freeze_event (user_id, server_updated_at);
create index freeze_event_purge_idx on public.freeze_event (deleted_at) where deleted_at is not null;
create index freeze_event_local_date_idx on public.freeze_event (user_id, local_date);
create trigger freeze_event_touch before insert or update on public.freeze_event
  for each row execute function public.touch_server_updated_at();
alter table public.freeze_event enable row level security;
revoke all on public.freeze_event from anon;
create policy freeze_event_select_own on public.freeze_event for select to authenticated
  using (user_id = (select auth.uid()));
create policy freeze_event_insert_own on public.freeze_event for insert to authenticated
  with check (user_id = (select auth.uid()));

create table public.game_switch_event (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_hlc text collate "C" not null check (created_hlc ~ '^[0-9a-f]{12}-[0-9a-f]{4}-.+$'),
  updated_hlc text collate "C" not null check (updated_hlc ~ '^[0-9a-f]{12}-[0-9a-f]{4}-.+$'),
  device_id uuid not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  intensity text not null check (intensity in ('off','subtle','full')),
  changed_at timestamptz not null
);

create index game_switch_event_pull_idx on public.game_switch_event (user_id, updated_hlc);
create index game_switch_event_server_idx on public.game_switch_event (user_id, server_updated_at);
create index game_switch_event_purge_idx on public.game_switch_event (deleted_at) where deleted_at is not null;
create trigger game_switch_event_touch before insert or update on public.game_switch_event
  for each row execute function public.touch_server_updated_at();
alter table public.game_switch_event enable row level security;
revoke all on public.game_switch_event from anon;
create policy game_switch_event_select_own on public.game_switch_event for select to authenticated
  using (user_id = (select auth.uid()));
create policy game_switch_event_insert_own on public.game_switch_event for insert to authenticated
  with check (user_id = (select auth.uid()));

create table public.task (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_hlc text collate "C" not null check (created_hlc ~ '^[0-9a-f]{12}-[0-9a-f]{4}-.+$'),
  updated_hlc text collate "C" not null check (updated_hlc ~ '^[0-9a-f]{12}-[0-9a-f]{4}-.+$'),
  device_id uuid not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  field_hlc jsonb not null default '{}',
  title text not null,
  notes text,
  due_on date,
  priority text not null default 'normal' check (priority in ('normal','high')),
  project_id uuid,
  goal_id uuid,
  in_inbox boolean not null default true,
  status text not null default 'open' check (status in ('open','done')),
  completed_on date,
  sort_order integer not null default 0
);

create index task_pull_idx on public.task (user_id, updated_hlc);
create index task_server_idx on public.task (user_id, server_updated_at);
create index task_purge_idx on public.task (deleted_at) where deleted_at is not null;
create index task_due_on_idx on public.task (user_id, due_on);
create index task_project_id_idx on public.task (user_id, project_id);
create trigger task_touch before insert or update on public.task
  for each row execute function public.touch_server_updated_at();
alter table public.task enable row level security;
revoke all on public.task from anon;
create policy task_select_own on public.task for select to authenticated
  using (user_id = (select auth.uid()));
create policy task_insert_own on public.task for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy task_update_own on public.task for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.project (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_hlc text collate "C" not null check (created_hlc ~ '^[0-9a-f]{12}-[0-9a-f]{4}-.+$'),
  updated_hlc text collate "C" not null check (updated_hlc ~ '^[0-9a-f]{12}-[0-9a-f]{4}-.+$'),
  device_id uuid not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  field_hlc jsonb not null default '{}',
  name text not null,
  goal_id uuid,
  status text not null default 'open' check (status in ('open','done','archived')),
  sort_order integer not null default 0
);

create index project_pull_idx on public.project (user_id, updated_hlc);
create index project_server_idx on public.project (user_id, server_updated_at);
create index project_purge_idx on public.project (deleted_at) where deleted_at is not null;
create index project_goal_id_idx on public.project (user_id, goal_id);
create trigger project_touch before insert or update on public.project
  for each row execute function public.touch_server_updated_at();
alter table public.project enable row level security;
revoke all on public.project from anon;
create policy project_select_own on public.project for select to authenticated
  using (user_id = (select auth.uid()));
create policy project_insert_own on public.project for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy project_update_own on public.project for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.list_item (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_hlc text collate "C" not null check (created_hlc ~ '^[0-9a-f]{12}-[0-9a-f]{4}-.+$'),
  updated_hlc text collate "C" not null check (updated_hlc ~ '^[0-9a-f]{12}-[0-9a-f]{4}-.+$'),
  device_id uuid not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  field_hlc jsonb not null default '{}',
  list text not null check (list in ('reading','ideas')),
  title text not null,
  note text,
  status text not null default 'next' check (status in ('now','next','finished')),
  finished_on date,
  sort_order integer not null default 0
);

create index list_item_pull_idx on public.list_item (user_id, updated_hlc);
create index list_item_server_idx on public.list_item (user_id, server_updated_at);
create index list_item_purge_idx on public.list_item (deleted_at) where deleted_at is not null;
create index list_item_list_status_idx on public.list_item (user_id, list, status);
create trigger list_item_touch before insert or update on public.list_item
  for each row execute function public.touch_server_updated_at();
alter table public.list_item enable row level security;
revoke all on public.list_item from anon;
create policy list_item_select_own on public.list_item for select to authenticated
  using (user_id = (select auth.uid()));
create policy list_item_insert_own on public.list_item for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy list_item_update_own on public.list_item for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
