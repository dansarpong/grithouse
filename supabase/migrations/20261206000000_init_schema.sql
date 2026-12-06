-- GritHouse schema: every entity from the plan's data model, Phase 2 included.
--
-- Every row carries the sync envelope: UUIDv7 id made on the device, user_id,
-- HLC stamps for creation and last change, the device id and a deleted_at
-- tombstone. Clients never hard-delete; purge_tombstones() (pg_cron, daily)
-- removes tombstones 30 days after the server last saw them.
-- HLC columns are COLLATE "C" so that text order is the HLC order, and the
-- physical part of a stamp may not be more than 1 day ahead of the server (the client
-- tolerates 3 days, so a stamp the server took never trips the client's drift check).
-- Helper functions live in the private schema, which the API does not expose.
-- Synced tables deliberately have no foreign keys to each other: records made
-- offline can arrive out of order. Derived values (goal progress, XP, levels,
-- area scores) are never stored.
--
-- Two kinds of table:
--   mutable      carry field_hlc and accept updates. A BEFORE UPDATE trigger
--                (merge_mutable) keeps the newer value per field, lets a set
--                deleted_at beat any concurrent edit, and never lowers
--                updated_hlc, so a stale full-row upsert cannot undo newer work.
--                jsonb map columns (user_settings.prefs, goal.weights) merge
--                per key, stamped under "<column>.<key>" in field_hlc.
--   append-only  insert-only (no UPDATE or DELETE grant). Clients push them with
--                insert ... on conflict do nothing.
-- Phase 2 homes (habit reminders, push subscriptions, Sunday nudge, journal key,
-- activity events) exist from the start so M7-M14 need no migration.

create extension if not exists pg_cron with schema pg_catalog;

create schema private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

create function private.is_hlc(stamp text) returns boolean
language sql stable
set search_path = ''
as $$
  select case
    when stamp ~ '^[0-9a-f]{12}-[0-9a-f]{4}-.{1,64}$'
      then ('x' || substr(stamp, 1, 12))::bit(48)::bigint
           <= (extract(epoch from now()) * 1000)::bigint + 86400000
    else false
  end;
$$;

-- Every value of a field_hlc map must be a valid stamp.
create function private.valid_field_hlc(stamps jsonb) returns boolean
language sql stable
set search_path = ''
as $$
  select case
    when jsonb_typeof(stamps) = 'object'
      then (select coalesce(bool_and(jsonb_typeof(value) = 'string' and private.is_hlc(value #>> '{}')), true)
            from jsonb_each(stamps))
    else false
  end;
$$;

create function private.touch_server_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new is not distinct from old then
    return new;
  end if;
  new.server_updated_at := now();
  return new;
end;
$$;

-- Arguments: comma-separated jsonb map columns, then semicolon-separated groups
-- of columns written together ("body+enc"; the first one's stamp decides).
create function private.merge_mutable() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  maps text[] := string_to_array(coalesce(tg_argv[0], ''), ',');
  grp text;
  members text[];
  leader jsonb := '{}';
  o jsonb := to_jsonb(old);
  n jsonb := to_jsonb(new);
  ofh jsonb := old.field_hlc;
  nfh jsonb := new.field_hlc;
  res jsonb := to_jsonb(old);
  rfh jsonb;
  k text;
  sub text;
  stamp text;
  merged jsonb;
  envelope text[] := array['id','user_id','created_hlc','updated_hlc','device_id','deleted_at','server_updated_at','field_hlc'];
  newer boolean := new.updated_hlc > old.updated_hlc;
  changed boolean := false;
begin
  if new.id <> old.id or new.user_id <> old.user_id then
    raise exception 'id and user_id cannot change' using errcode = '23514';
  end if;
  if not private.valid_field_hlc(nfh) then
    raise exception 'field_hlc holds an invalid or future stamp' using errcode = '23514';
  end if;

  for grp in select unnest(string_to_array(coalesce(tg_argv[1], ''), ';')) loop
    members := string_to_array(grp, '+');
    for i in 1 .. cardinality(members) loop
      leader := leader || jsonb_build_object(members[i], members[1]);
    end loop;
  end loop;

  select coalesce(jsonb_object_agg(key, top), '{}') into rfh
  from (
    select key, max(value collate "C") as top
    from (select * from jsonb_each_text(ofh) union all select * from jsonb_each_text(nfh)) s
    group by key
  ) m;

  for k in select jsonb_object_keys(n) loop
    continue when k = any(envelope) or k = any(maps);
    stamp := coalesce(leader ->> k, k);
    if coalesce(nfh ->> stamp, '') > coalesce(ofh ->> stamp, '') collate "C" then
      res := jsonb_set(res, array[k], n -> k);
      changed := true;
    end if;
  end loop;

  foreach k in array maps loop
    continue when k = '';
    merged := coalesce(o -> k, '{}');
    for sub in select jsonb_object_keys(coalesce(n -> k, '{}')) loop
      if coalesce(nfh ->> (k || '.' || sub), '') > coalesce(ofh ->> (k || '.' || sub), '') collate "C" then
        merged := jsonb_set(merged, array[sub], (n -> k) -> sub);
        changed := true;
      end if;
    end loop;
    res := jsonb_set(res, array[k], merged);
  end loop;

  if old.deleted_at is null then
    if new.deleted_at is not null
      and coalesce(nfh ->> 'deleted_at', '') > coalesce(ofh ->> 'deleted_at', '') collate "C" then
      res := jsonb_set(res, '{deleted_at}', n -> 'deleted_at');
      changed := true;
    end if;
  elsif new.deleted_at is null
    and coalesce(nfh ->> 'deleted_at', '') > coalesce(ofh ->> 'deleted_at', '') collate "C" then
    res := jsonb_set(res, '{deleted_at}', 'null');
    changed := true;
  end if;

  res := res || jsonb_build_object(
    'updated_hlc', case when changed and newer then new.updated_hlc else old.updated_hlc end,
    'device_id', case when changed and newer then new.device_id else old.device_id end,
    'field_hlc', rfh
  );
  new := jsonb_populate_record(old, res);
  return new;
end;
$$;

create function private.purge_tombstones() returns integer
language plpgsql
set search_path = ''
as $$
declare
  cutoff timestamptz := now() - interval '30 days';
  total integer := 0;
  n integer;
  t text;
begin
  with gone as (
    delete from public.habit where deleted_at is not null and server_updated_at < cutoff
    returning id, user_id
  ),
  sched as (
    delete from public.habit_schedule x using gone g where x.habit_id = g.id and x.user_id = g.user_id returning 1
  ),
  ticks as (
    delete from public.checkin x using gone g where x.habit_id = g.id and x.user_id = g.user_id returning 1
  )
  select (select count(*) from gone) + (select count(*) from sched) + (select count(*) from ticks) into n;
  total := total + n;

  foreach t in array array['user_settings', 'area', 'goal', 'habit_goal_link', 'journal_entry', 'task', 'project', 'list_item', 'push_subscription'] loop
    execute format(
      'delete from public.%I where deleted_at is not null and server_updated_at < $1', t
    ) using cutoff;
    get diagnostics n = row_count;
    total := total + n;
  end loop;
  return total;
end;
$$;

revoke execute on function private.is_hlc(text) from public, anon;
grant execute on function private.is_hlc(text) to authenticated, service_role;
revoke execute on function private.valid_field_hlc(jsonb) from public, anon;
grant execute on function private.valid_field_hlc(jsonb) to authenticated, service_role;
revoke execute on function private.touch_server_updated_at() from public, anon, authenticated;
revoke execute on function private.merge_mutable() from public, anon, authenticated;
revoke execute on function private.purge_tombstones() from public, anon, authenticated;

-- Tables are closed by default: nothing is granted unless listed below.
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;

create table public.user_settings (
  id uuid primary key default auth.uid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_hlc text collate "C" not null check (private.is_hlc(created_hlc)),
  updated_hlc text collate "C" not null check (private.is_hlc(updated_hlc)),
  device_id uuid not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  field_hlc jsonb not null default '{}' check (jsonb_typeof(field_hlc) = 'object' and private.valid_field_hlc(field_hlc) and octet_length(field_hlc::text) <= 32768),
  timezone text not null default 'UTC' check (char_length(timezone) <= 64),
  week_start smallint not null default 1 check (week_start between 1 and 7),
  game_intensity text not null default 'subtle' check (game_intensity in ('off','subtle','full')),
  xp_experiment_group text check (xp_experiment_group in ('game','control')),
  hub_name text check (char_length(hub_name) <= 100),
  celebrations boolean not null default true,
  haptics boolean not null default true,
  sunday_nudge boolean not null default false,
  journal_key jsonb check (jsonb_typeof(journal_key) = 'object' and octet_length(journal_key::text) <= 2048),
  prefs jsonb not null default '{}' check (jsonb_typeof(prefs) = 'object' and octet_length(prefs::text) <= 16384),
  check (id = user_id)
);

create index user_settings_pull_idx on public.user_settings (user_id, updated_hlc);
create index user_settings_server_idx on public.user_settings (user_id, server_updated_at);
create index user_settings_purge_idx on public.user_settings (server_updated_at) where deleted_at is not null;
create trigger user_settings_touch before insert or update on public.user_settings
  for each row execute function private.touch_server_updated_at();
create trigger user_settings_merge before update on public.user_settings
  for each row execute function private.merge_mutable('prefs', '');
alter table public.user_settings enable row level security;
revoke all on public.user_settings from anon, authenticated;
grant select, insert, update on public.user_settings to authenticated;
create policy user_settings_select_own on public.user_settings for select to authenticated
  using (user_id = (select auth.uid()));
create policy user_settings_insert_own on public.user_settings for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy user_settings_update_own on public.user_settings for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.area (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_hlc text collate "C" not null check (private.is_hlc(created_hlc)),
  updated_hlc text collate "C" not null check (private.is_hlc(updated_hlc)),
  device_id uuid not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  field_hlc jsonb not null default '{}' check (jsonb_typeof(field_hlc) = 'object' and private.valid_field_hlc(field_hlc) and octet_length(field_hlc::text) <= 32768),
  name text not null check (char_length(name) <= 100),
  icon text not null check (char_length(icon) <= 50),
  sort_order double precision not null default 0
);

create index area_pull_idx on public.area (user_id, updated_hlc);
create index area_server_idx on public.area (user_id, server_updated_at);
create index area_purge_idx on public.area (server_updated_at) where deleted_at is not null;
create trigger area_touch before insert or update on public.area
  for each row execute function private.touch_server_updated_at();
create trigger area_merge before update on public.area
  for each row execute function private.merge_mutable();
alter table public.area enable row level security;
revoke all on public.area from anon, authenticated;
grant select, insert, update on public.area to authenticated;
create policy area_select_own on public.area for select to authenticated
  using (user_id = (select auth.uid()));
create policy area_insert_own on public.area for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy area_update_own on public.area for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.goal (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_hlc text collate "C" not null check (private.is_hlc(created_hlc)),
  updated_hlc text collate "C" not null check (private.is_hlc(updated_hlc)),
  device_id uuid not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  field_hlc jsonb not null default '{}' check (jsonb_typeof(field_hlc) = 'object' and private.valid_field_hlc(field_hlc) and octet_length(field_hlc::text) <= 32768),
  name text not null check (char_length(name) <= 200),
  area_id uuid,
  type text not null check (type in ('total','consistency','amount','streak','mixed')),
  target numeric not null default 0 check (target >= 0),
  unit text check (char_length(unit) <= 30),
  starts_on date,
  ends_on date,
  status text not null default 'not_started' check (status in ('not_started','in_progress','achieved','dropped')),
  achieved_on date,
  weights jsonb not null default '{}' check (jsonb_typeof(weights) = 'object' and octet_length(weights::text) <= 8192)
);

create index goal_pull_idx on public.goal (user_id, updated_hlc);
create index goal_server_idx on public.goal (user_id, server_updated_at);
create index goal_purge_idx on public.goal (server_updated_at) where deleted_at is not null;
create index goal_status_idx on public.goal (user_id, status);
create trigger goal_touch before insert or update on public.goal
  for each row execute function private.touch_server_updated_at();
create trigger goal_merge before update on public.goal
  for each row execute function private.merge_mutable('weights', '');
alter table public.goal enable row level security;
revoke all on public.goal from anon, authenticated;
grant select, insert, update on public.goal to authenticated;
create policy goal_select_own on public.goal for select to authenticated
  using (user_id = (select auth.uid()));
create policy goal_insert_own on public.goal for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy goal_update_own on public.goal for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.habit (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_hlc text collate "C" not null check (private.is_hlc(created_hlc)),
  updated_hlc text collate "C" not null check (private.is_hlc(updated_hlc)),
  device_id uuid not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  field_hlc jsonb not null default '{}' check (jsonb_typeof(field_hlc) = 'object' and private.valid_field_hlc(field_hlc) and octet_length(field_hlc::text) <= 32768),
  name text not null check (char_length(name) <= 200),
  icon text not null check (char_length(icon) <= 50),
  color text not null check (char_length(color) <= 30),
  kind text not null default 'yes_no' check (kind in ('yes_no','quantity')),
  unit text check (char_length(unit) <= 30),
  archived boolean not null default false,
  when_cue text check (char_length(when_cue) <= 200),
  area_id uuid,
  sort_order double precision not null default 0,
  reminder_time text check (reminder_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  reminder_enabled boolean not null default false
);

create index habit_pull_idx on public.habit (user_id, updated_hlc);
create index habit_server_idx on public.habit (user_id, server_updated_at);
create index habit_purge_idx on public.habit (server_updated_at) where deleted_at is not null;
create index habit_sort_order_idx on public.habit (user_id, sort_order);
create trigger habit_touch before insert or update on public.habit
  for each row execute function private.touch_server_updated_at();
create trigger habit_merge before update on public.habit
  for each row execute function private.merge_mutable();
alter table public.habit enable row level security;
revoke all on public.habit from anon, authenticated;
grant select, insert, update on public.habit to authenticated;
create policy habit_select_own on public.habit for select to authenticated
  using (user_id = (select auth.uid()));
create policy habit_insert_own on public.habit for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy habit_update_own on public.habit for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.habit_goal_link (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_hlc text collate "C" not null check (private.is_hlc(created_hlc)),
  updated_hlc text collate "C" not null check (private.is_hlc(updated_hlc)),
  device_id uuid not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  field_hlc jsonb not null default '{}' check (jsonb_typeof(field_hlc) = 'object' and private.valid_field_hlc(field_hlc) and octet_length(field_hlc::text) <= 32768),
  habit_id uuid not null,
  goal_id uuid not null,
  weight numeric not null default 1 check (weight >= 0),
  linked_on date not null,
  unlinked_on date
);

create index habit_goal_link_pull_idx on public.habit_goal_link (user_id, updated_hlc);
create index habit_goal_link_server_idx on public.habit_goal_link (user_id, server_updated_at);
create index habit_goal_link_purge_idx on public.habit_goal_link (server_updated_at) where deleted_at is not null;
create index habit_goal_link_habit_id_idx on public.habit_goal_link (user_id, habit_id);
create index habit_goal_link_goal_id_idx on public.habit_goal_link (user_id, goal_id);
create trigger habit_goal_link_touch before insert or update on public.habit_goal_link
  for each row execute function private.touch_server_updated_at();
create trigger habit_goal_link_merge before update on public.habit_goal_link
  for each row execute function private.merge_mutable();
alter table public.habit_goal_link enable row level security;
revoke all on public.habit_goal_link from anon, authenticated;
grant select, insert, update on public.habit_goal_link to authenticated;
create policy habit_goal_link_select_own on public.habit_goal_link for select to authenticated
  using (user_id = (select auth.uid()));
create policy habit_goal_link_insert_own on public.habit_goal_link for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy habit_goal_link_update_own on public.habit_goal_link for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.journal_entry (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_hlc text collate "C" not null check (private.is_hlc(created_hlc)),
  updated_hlc text collate "C" not null check (private.is_hlc(updated_hlc)),
  device_id uuid not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  field_hlc jsonb not null default '{}' check (jsonb_typeof(field_hlc) = 'object' and private.valid_field_hlc(field_hlc) and octet_length(field_hlc::text) <= 32768),
  local_date date not null,
  body text not null check (char_length(body) <= 500000),
  enc jsonb not null default '{}' check (jsonb_typeof(enc) = 'object' and octet_length(enc::text) <= 2048),
  tags text[] not null default '{}' check (cardinality(tags) <= 50),
  conflict_of uuid
);

create index journal_entry_pull_idx on public.journal_entry (user_id, updated_hlc);
create index journal_entry_server_idx on public.journal_entry (user_id, server_updated_at);
create index journal_entry_purge_idx on public.journal_entry (server_updated_at) where deleted_at is not null;
create index journal_entry_local_date_idx on public.journal_entry (user_id, local_date);
create trigger journal_entry_touch before insert or update on public.journal_entry
  for each row execute function private.touch_server_updated_at();
create trigger journal_entry_merge before update on public.journal_entry
  for each row execute function private.merge_mutable('', 'body+enc');
alter table public.journal_entry enable row level security;
revoke all on public.journal_entry from anon, authenticated;
grant select, insert, update on public.journal_entry to authenticated;
create policy journal_entry_select_own on public.journal_entry for select to authenticated
  using (user_id = (select auth.uid()));
create policy journal_entry_insert_own on public.journal_entry for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy journal_entry_update_own on public.journal_entry for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.task (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_hlc text collate "C" not null check (private.is_hlc(created_hlc)),
  updated_hlc text collate "C" not null check (private.is_hlc(updated_hlc)),
  device_id uuid not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  field_hlc jsonb not null default '{}' check (jsonb_typeof(field_hlc) = 'object' and private.valid_field_hlc(field_hlc) and octet_length(field_hlc::text) <= 32768),
  title text not null check (char_length(title) <= 500),
  notes text check (char_length(notes) <= 10000),
  due_on date,
  priority text not null default 'normal' check (priority in ('normal','high')),
  project_id uuid,
  goal_id uuid,
  in_inbox boolean not null default true,
  status text not null default 'open' check (status in ('open','done')),
  completed_on date,
  sort_order double precision not null default 0
);

create index task_pull_idx on public.task (user_id, updated_hlc);
create index task_server_idx on public.task (user_id, server_updated_at);
create index task_purge_idx on public.task (server_updated_at) where deleted_at is not null;
create index task_due_on_idx on public.task (user_id, due_on);
create index task_project_id_idx on public.task (user_id, project_id);
create trigger task_touch before insert or update on public.task
  for each row execute function private.touch_server_updated_at();
create trigger task_merge before update on public.task
  for each row execute function private.merge_mutable('', 'status+completed_on');
alter table public.task enable row level security;
revoke all on public.task from anon, authenticated;
grant select, insert, update on public.task to authenticated;
create policy task_select_own on public.task for select to authenticated
  using (user_id = (select auth.uid()));
create policy task_insert_own on public.task for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy task_update_own on public.task for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.project (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_hlc text collate "C" not null check (private.is_hlc(created_hlc)),
  updated_hlc text collate "C" not null check (private.is_hlc(updated_hlc)),
  device_id uuid not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  field_hlc jsonb not null default '{}' check (jsonb_typeof(field_hlc) = 'object' and private.valid_field_hlc(field_hlc) and octet_length(field_hlc::text) <= 32768),
  name text not null check (char_length(name) <= 200),
  goal_id uuid,
  status text not null default 'open' check (status in ('open','done','archived')),
  sort_order double precision not null default 0
);

create index project_pull_idx on public.project (user_id, updated_hlc);
create index project_server_idx on public.project (user_id, server_updated_at);
create index project_purge_idx on public.project (server_updated_at) where deleted_at is not null;
create index project_goal_id_idx on public.project (user_id, goal_id);
create trigger project_touch before insert or update on public.project
  for each row execute function private.touch_server_updated_at();
create trigger project_merge before update on public.project
  for each row execute function private.merge_mutable();
alter table public.project enable row level security;
revoke all on public.project from anon, authenticated;
grant select, insert, update on public.project to authenticated;
create policy project_select_own on public.project for select to authenticated
  using (user_id = (select auth.uid()));
create policy project_insert_own on public.project for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy project_update_own on public.project for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.list_item (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_hlc text collate "C" not null check (private.is_hlc(created_hlc)),
  updated_hlc text collate "C" not null check (private.is_hlc(updated_hlc)),
  device_id uuid not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  field_hlc jsonb not null default '{}' check (jsonb_typeof(field_hlc) = 'object' and private.valid_field_hlc(field_hlc) and octet_length(field_hlc::text) <= 32768),
  list text not null check (list in ('reading','ideas')),
  title text not null check (char_length(title) <= 300),
  note text check (char_length(note) <= 5000),
  status text not null default 'next' check (status in ('now','next','finished')),
  finished_on date,
  sort_order double precision not null default 0
);

create index list_item_pull_idx on public.list_item (user_id, updated_hlc);
create index list_item_server_idx on public.list_item (user_id, server_updated_at);
create index list_item_purge_idx on public.list_item (server_updated_at) where deleted_at is not null;
create index list_item_list_status_idx on public.list_item (user_id, list, status);
create trigger list_item_touch before insert or update on public.list_item
  for each row execute function private.touch_server_updated_at();
create trigger list_item_merge before update on public.list_item
  for each row execute function private.merge_mutable('', 'status+finished_on');
alter table public.list_item enable row level security;
revoke all on public.list_item from anon, authenticated;
grant select, insert, update on public.list_item to authenticated;
create policy list_item_select_own on public.list_item for select to authenticated
  using (user_id = (select auth.uid()));
create policy list_item_insert_own on public.list_item for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy list_item_update_own on public.list_item for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.push_subscription (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_hlc text collate "C" not null check (private.is_hlc(created_hlc)),
  updated_hlc text collate "C" not null check (private.is_hlc(updated_hlc)),
  device_id uuid not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  field_hlc jsonb not null default '{}' check (jsonb_typeof(field_hlc) = 'object' and private.valid_field_hlc(field_hlc) and octet_length(field_hlc::text) <= 32768),
  endpoint text not null check (char_length(endpoint) <= 2048),
  p256dh text not null check (char_length(p256dh) <= 256),
  auth text not null check (char_length(auth) <= 128),
  label text check (char_length(label) <= 100)
);

create index push_subscription_pull_idx on public.push_subscription (user_id, updated_hlc);
create index push_subscription_server_idx on public.push_subscription (user_id, server_updated_at);
create index push_subscription_purge_idx on public.push_subscription (server_updated_at) where deleted_at is not null;
create index push_subscription_endpoint_idx on public.push_subscription (user_id, endpoint);
create trigger push_subscription_touch before insert or update on public.push_subscription
  for each row execute function private.touch_server_updated_at();
create trigger push_subscription_merge before update on public.push_subscription
  for each row execute function private.merge_mutable();
alter table public.push_subscription enable row level security;
revoke all on public.push_subscription from anon, authenticated;
grant select, insert, update on public.push_subscription to authenticated;
create policy push_subscription_select_own on public.push_subscription for select to authenticated
  using (user_id = (select auth.uid()));
create policy push_subscription_insert_own on public.push_subscription for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy push_subscription_update_own on public.push_subscription for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.habit_schedule (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_hlc text collate "C" not null check (private.is_hlc(created_hlc)),
  updated_hlc text collate "C" not null check (private.is_hlc(updated_hlc)),
  device_id uuid not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  habit_id uuid not null,
  effective_from date not null,
  rule text not null check (rule in ('daily','times_per_week','set_days')),
  times_per_week smallint check (times_per_week between 1 and 7),
  days smallint[] check (days <@ array[1,2,3,4,5,6,7]::smallint[]),
  quantity_target numeric check (quantity_target > 0),
  check ((rule = 'times_per_week') = (times_per_week is not null)),
  check ((rule = 'set_days') = (coalesce(cardinality(days), 0) >= 1))
);

create index habit_schedule_pull_idx on public.habit_schedule (user_id, updated_hlc);
create index habit_schedule_server_idx on public.habit_schedule (user_id, server_updated_at);
create index habit_schedule_purge_idx on public.habit_schedule (server_updated_at) where deleted_at is not null;
create index habit_schedule_habit_id_effective_from_idx on public.habit_schedule (user_id, habit_id, effective_from);
create trigger habit_schedule_touch before insert or update on public.habit_schedule
  for each row execute function private.touch_server_updated_at();
alter table public.habit_schedule enable row level security;
revoke all on public.habit_schedule from anon, authenticated;
grant select, insert on public.habit_schedule to authenticated;
create policy habit_schedule_select_own on public.habit_schedule for select to authenticated
  using (user_id = (select auth.uid()));
create policy habit_schedule_insert_own on public.habit_schedule for insert to authenticated
  with check (user_id = (select auth.uid()));

create table public.checkin (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_hlc text collate "C" not null check (private.is_hlc(created_hlc)),
  updated_hlc text collate "C" not null check (private.is_hlc(updated_hlc)),
  device_id uuid not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  habit_id uuid not null,
  local_date date not null,
  value numeric not null default 1 check (value > 0),
  action text not null check (action in ('add','remove'))
);

create index checkin_pull_idx on public.checkin (user_id, updated_hlc);
create index checkin_server_idx on public.checkin (user_id, server_updated_at);
create index checkin_purge_idx on public.checkin (server_updated_at) where deleted_at is not null;
create index checkin_habit_id_local_date_idx on public.checkin (user_id, habit_id, local_date);
create index checkin_local_date_idx on public.checkin (user_id, local_date);
create trigger checkin_touch before insert or update on public.checkin
  for each row execute function private.touch_server_updated_at();
alter table public.checkin enable row level security;
revoke all on public.checkin from anon, authenticated;
grant select, insert on public.checkin to authenticated;
create policy checkin_select_own on public.checkin for select to authenticated
  using (user_id = (select auth.uid()));
create policy checkin_insert_own on public.checkin for insert to authenticated
  with check (user_id = (select auth.uid()));

create table public.mood_checkin (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_hlc text collate "C" not null check (private.is_hlc(created_hlc)),
  updated_hlc text collate "C" not null check (private.is_hlc(updated_hlc)),
  device_id uuid not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  local_date date not null,
  mood smallint check (mood between 1 and 5),
  energy smallint check (energy between 1 and 5)
);

create index mood_checkin_pull_idx on public.mood_checkin (user_id, updated_hlc);
create index mood_checkin_server_idx on public.mood_checkin (user_id, server_updated_at);
create index mood_checkin_purge_idx on public.mood_checkin (server_updated_at) where deleted_at is not null;
create index mood_checkin_local_date_idx on public.mood_checkin (user_id, local_date);
create trigger mood_checkin_touch before insert or update on public.mood_checkin
  for each row execute function private.touch_server_updated_at();
alter table public.mood_checkin enable row level security;
revoke all on public.mood_checkin from anon, authenticated;
grant select, insert on public.mood_checkin to authenticated;
create policy mood_checkin_select_own on public.mood_checkin for select to authenticated
  using (user_id = (select auth.uid()));
create policy mood_checkin_insert_own on public.mood_checkin for insert to authenticated
  with check (user_id = (select auth.uid()));

create table public.freeze_event (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_hlc text collate "C" not null check (private.is_hlc(created_hlc)),
  updated_hlc text collate "C" not null check (private.is_hlc(updated_hlc)),
  device_id uuid not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  kind text not null check (kind in ('earned','spent')),
  local_date date not null,
  covers_date date
);

create index freeze_event_pull_idx on public.freeze_event (user_id, updated_hlc);
create index freeze_event_server_idx on public.freeze_event (user_id, server_updated_at);
create index freeze_event_purge_idx on public.freeze_event (server_updated_at) where deleted_at is not null;
create index freeze_event_local_date_idx on public.freeze_event (user_id, local_date);
create trigger freeze_event_touch before insert or update on public.freeze_event
  for each row execute function private.touch_server_updated_at();
alter table public.freeze_event enable row level security;
revoke all on public.freeze_event from anon, authenticated;
grant select, insert on public.freeze_event to authenticated;
create policy freeze_event_select_own on public.freeze_event for select to authenticated
  using (user_id = (select auth.uid()));
create policy freeze_event_insert_own on public.freeze_event for insert to authenticated
  with check (user_id = (select auth.uid()));

create table public.game_switch_event (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_hlc text collate "C" not null check (private.is_hlc(created_hlc)),
  updated_hlc text collate "C" not null check (private.is_hlc(updated_hlc)),
  device_id uuid not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  intensity text not null check (intensity in ('off','subtle','full')),
  changed_at timestamptz not null
);

create index game_switch_event_pull_idx on public.game_switch_event (user_id, updated_hlc);
create index game_switch_event_server_idx on public.game_switch_event (user_id, server_updated_at);
create index game_switch_event_purge_idx on public.game_switch_event (server_updated_at) where deleted_at is not null;
create trigger game_switch_event_touch before insert or update on public.game_switch_event
  for each row execute function private.touch_server_updated_at();
alter table public.game_switch_event enable row level security;
revoke all on public.game_switch_event from anon, authenticated;
grant select, insert on public.game_switch_event to authenticated;
create policy game_switch_event_select_own on public.game_switch_event for select to authenticated
  using (user_id = (select auth.uid()));
create policy game_switch_event_insert_own on public.game_switch_event for insert to authenticated
  with check (user_id = (select auth.uid()));

create table public.activity_event (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_hlc text collate "C" not null check (private.is_hlc(created_hlc)),
  updated_hlc text collate "C" not null check (private.is_hlc(updated_hlc)),
  device_id uuid not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  kind text not null check (kind in ('task_completed','journal_entry','results_viewed','goal_achieved','quest_completed','achievement_unlocked')),
  local_date date not null,
  ref_id text not null check (char_length(ref_id) between 1 and 64),
  unique (user_id, kind, ref_id)
);

create index activity_event_pull_idx on public.activity_event (user_id, updated_hlc);
create index activity_event_server_idx on public.activity_event (user_id, server_updated_at);
create index activity_event_purge_idx on public.activity_event (server_updated_at) where deleted_at is not null;
create index activity_event_local_date_idx on public.activity_event (user_id, local_date);
create trigger activity_event_touch before insert or update on public.activity_event
  for each row execute function private.touch_server_updated_at();
alter table public.activity_event enable row level security;
revoke all on public.activity_event from anon, authenticated;
grant select, insert on public.activity_event to authenticated;
create policy activity_event_select_own on public.activity_event for select to authenticated
  using (user_id = (select auth.uid()));
create policy activity_event_insert_own on public.activity_event for insert to authenticated
  with check (user_id = (select auth.uid()));

-- Daily at 03:17 UTC. cron.schedule replaces a job with the same name.
select cron.schedule('purge-tombstones', '17 3 * * *', 'select private.purge_tombstones()');
