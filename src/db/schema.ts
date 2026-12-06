import { Dexie, type EntityTable } from 'dexie';
import type { EntityMap, TableName } from '../core';

export type OutboxOp = 'put' | 'delete';

/**
 * One pending change to push. The row itself is read from its table at push
 * time (so repeated edits collapse into the latest state); `fields` says which
 * fields this write touched, for per-field last-writer-wins.
 */
export interface OutboxEntry {
  seq?: number;
  table: TableName;
  record_id: string;
  op: OutboxOp;
  fields: string[];
  hlc: string;
  created_at: string;
  attempts: number;
  last_error: string | null;
}

/**
 * A change the server refuses for good (a value its checks reject). Sync sets it aside here, so
 * it never blocks the rest or retries forever; the row itself stays in its table on the device.
 * A later edit of the same record is pushed again and clears the entry once it is accepted.
 */
export interface QuarantineEntry {
  seq?: number;
  table: TableName;
  record_id: string;
  /** Postgres error code the server answered with. */
  code: string | null;
  message: string;
  at: string;
}

/** Device-local key/value: device id, HLC state, pull cursors. Never synced. */
export interface MetaEntry {
  key: string;
  value: unknown;
}

type Tables = { [K in TableName]: EntityTable<EntityMap[K], 'id'> };

export type GritDb = Dexie &
  Tables & {
    outbox: EntityTable<OutboxEntry, 'seq'>;
    quarantine: EntityTable<QuarantineEntry, 'seq'>;
    meta: EntityTable<MetaEntry, 'key'>;
  };

/**
 * `deleted_at` is indexed so the index holds only tombstones (Dexie leaves null
 * out of an index), which makes the 30-day purge a cheap range scan.
 * `updated_hlc` is indexed on every table for push/pull ordering.
 */
export const SCHEMA_V1: Record<TableName | 'outbox' | 'meta', string> = {
  user_settings: 'id, updated_hlc, deleted_at',
  area: 'id, updated_hlc, deleted_at, sort_order',
  goal: 'id, updated_hlc, deleted_at, status, area_id',
  habit: 'id, updated_hlc, deleted_at, area_id, sort_order',
  habit_schedule: 'id, updated_hlc, deleted_at, [habit_id+effective_from]',
  habit_goal_link: 'id, updated_hlc, deleted_at, habit_id, goal_id',
  checkin: 'id, updated_hlc, deleted_at, local_date, [habit_id+local_date]',
  mood_checkin: 'id, updated_hlc, deleted_at, local_date',
  journal_entry: 'id, updated_hlc, deleted_at, local_date, *tags, conflict_of',
  freeze_event: 'id, updated_hlc, deleted_at, local_date',
  game_switch_event: 'id, updated_hlc, deleted_at',
  activity_event: 'id, updated_hlc, deleted_at, local_date, [kind+ref_id]',
  push_subscription: 'id, updated_hlc, deleted_at, endpoint',
  task: 'id, updated_hlc, deleted_at, due_on, project_id, goal_id, status',
  project: 'id, updated_hlc, deleted_at, goal_id',
  list_item: 'id, updated_hlc, deleted_at, [list+status]',
  outbox: '++seq, table, record_id, [table+record_id]',
  meta: 'key',
};

/** Version 2 (M3) adds the quarantine table; every other store is unchanged. */
export const SCHEMA_V2_ADDED = { quarantine: '++seq, [table+record_id]' } as const;

export const SCHEMA: Record<TableName | 'outbox' | 'meta' | 'quarantine', string> = {
  ...SCHEMA_V1,
  ...SCHEMA_V2_ADDED,
};

export function createDb(name: string): GritDb {
  const db = new Dexie(name) as GritDb;
  db.version(1).stores(SCHEMA_V1);
  db.version(2).stores(SCHEMA_V2_ADDED);
  return db;
}

/** One database per account on this device, so accounts never mix. */
export function dbNameFor(userId: string): string {
  return `grithouse-${userId}`;
}
