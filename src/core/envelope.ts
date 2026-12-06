import type { HybridLogicalClock } from './hlc';
import { uuid7 } from './uuid7';

/** Fields every synced record carries. */
export interface Envelope {
  /** UUIDv7 made on the device. */
  id: string;
  user_id: string;
  created_hlc: string;
  updated_hlc: string;
  device_id: string;
  /** ISO timestamp of the deletion, or null. Rows are tombstoned, never hard-deleted; purged after 30 days. */
  deleted_at: string | null;
}

/**
 * Envelope of records that can be edited after creation. `field_hlc` holds the
 * stamp of the last write to each field, so sync can keep the newest value per
 * field (rename on one device and recolour on another both survive).
 */
export interface MutableEnvelope extends Envelope {
  field_hlc: Record<string, string>;
}

export const ENVELOPE_KEYS = [
  'id',
  'user_id',
  'created_hlc',
  'updated_hlc',
  'device_id',
  'deleted_at',
  'field_hlc',
] as const;

const ENVELOPE_KEY_SET = new Set<string>(ENVELOPE_KEYS);

export interface RecordContext {
  userId: string;
  deviceId: string;
  clock: HybridLogicalClock;
  newId?: () => string;
}

type Body<T> = Omit<T, keyof MutableEnvelope>;
type AppendBody<T> = Omit<T, keyof Envelope>;

/** New editable record: every field is stamped with the creation HLC. */
export function createRecord<T extends MutableEnvelope>(ctx: RecordContext, body: Body<T>): T {
  const hlc = ctx.clock.now();
  const field_hlc: Record<string, string> = {};
  for (const key of Object.keys(body)) field_hlc[key] = hlc;
  return {
    ...body,
    id: (ctx.newId ?? uuid7)(),
    user_id: ctx.userId,
    created_hlc: hlc,
    updated_hlc: hlc,
    device_id: ctx.deviceId,
    deleted_at: null,
    field_hlc,
  } as unknown as T;
}

/** New append-only record (check-in, mood, freeze event, schedule version, activity event). */
export function createAppendOnly<T extends Envelope>(ctx: RecordContext, body: AppendBody<T>): T {
  const hlc = ctx.clock.now();
  return {
    ...body,
    id: (ctx.newId ?? uuid7)(),
    user_id: ctx.userId,
    created_hlc: hlc,
    updated_hlc: hlc,
    device_id: ctx.deviceId,
    deleted_at: null,
  } as unknown as T;
}

export interface Change<T> {
  record: T;
  /** Fields that really changed, for the outbox. */
  fields: string[];
}

export interface UpdateOptions {
  /**
   * jsonb map columns (`MAP_FIELDS[table]`) that merge per key: only the keys that
   * changed are stamped, as `<column>.<key>`. A key that is dropped from the patch is
   * kept with the value null, because the server never removes keys.
   */
  maps?: readonly string[];
}

/** Edit an editable record. Unchanged fields keep their stamp. */
export function updateRecord<T extends MutableEnvelope>(
  ctx: RecordContext,
  record: T,
  patch: Partial<Body<T>>,
  options: UpdateOptions = {},
): Change<T> {
  const maps = new Set<string>(options.maps ?? []);
  const current = record as unknown as Record<string, unknown>;
  const incoming = patch as Record<string, unknown>;
  const values: Record<string, unknown> = {};
  const fields: string[] = [];
  for (const key of Object.keys(incoming)) {
    if (ENVELOPE_KEY_SET.has(key)) throw new Error(`Cannot patch envelope field "${key}"`);
    if (maps.has(key)) {
      const before = (current[key] ?? {}) as Record<string, unknown>;
      const after = (incoming[key] ?? {}) as Record<string, unknown>;
      const merged: Record<string, unknown> = { ...before };
      for (const sub of new Set([...Object.keys(before), ...Object.keys(after)])) {
        const next = sub in after ? after[sub] : null;
        if (isEqual(before[sub], next)) continue;
        merged[sub] = next;
        fields.push(`${key}.${sub}`);
      }
      values[key] = merged;
    } else if (!isEqual(current[key], incoming[key])) {
      values[key] = incoming[key];
      fields.push(key);
    }
  }
  if (fields.length === 0) return { record, fields };
  const hlc = ctx.clock.now();
  const field_hlc = { ...record.field_hlc };
  for (const field of fields) field_hlc[field] = hlc;
  return {
    record: { ...record, ...values, updated_hlc: hlc, device_id: ctx.deviceId, field_hlc },
    fields,
  };
}

/**
 * Tombstone an editable record. Restore by passing `null`. Append-only records
 * (check-ins, mood, freeze, schedule, activity) can't be deleted: the type says so,
 * and a parent's tombstone hides them.
 */
export function setDeleted<T extends MutableEnvelope>(
  ctx: RecordContext,
  record: T,
  deletedAt: string | null,
): T {
  const hlc = ctx.clock.now();
  return {
    ...record,
    deleted_at: deletedAt,
    updated_hlc: hlc,
    device_id: ctx.deviceId,
    field_hlc: { ...record.field_hlc, deleted_at: hlc },
  };
}

export const PURGE_AFTER_DAYS = 30;

/** True when a tombstone is old enough to purge for good. */
export function isPurgeable(record: Envelope, now: Date): boolean {
  if (!record.deleted_at) return false;
  return now.getTime() - new Date(record.deleted_at).getTime() >= PURGE_AFTER_DAYS * 86_400_000;
}

function isEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a === 'object' && typeof b === 'object' && a && b) {
    return JSON.stringify(a) === JSON.stringify(b);
  }
  return false;
}
