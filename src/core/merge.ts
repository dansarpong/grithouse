import type { MutableEnvelope } from './envelope';
import type { MutableTableName } from './types';

/**
 * How a mutable table merges, mirroring `private.merge_mutable(maps, groups)` in the
 * database: the same rules run on the device when a pulled row meets the local copy.
 * `merge.test.ts` checks this table against the migration's trigger arguments.
 */
export interface MergeSpec {
  /** jsonb map columns that merge per key (`field_hlc["<column>.<key>"]`). */
  maps: readonly string[];
  /** Columns written together: the first one's stamp decides for all of them. */
  groups: readonly (readonly string[])[];
}

const NONE: MergeSpec = { maps: [], groups: [] };

export const MERGE_SPECS: Record<MutableTableName, MergeSpec> = {
  user_settings: { maps: ['prefs'], groups: [] },
  area: NONE,
  goal: { maps: ['weights'], groups: [['status', 'achieved_on']] },
  habit: NONE,
  habit_goal_link: NONE,
  journal_entry: { maps: [], groups: [['body', 'enc', 'tags']] },
  push_subscription: NONE,
  task: { maps: [], groups: [['status', 'completed_on']] },
  project: NONE,
  list_item: { maps: [], groups: [['status', 'finished_on']] },
};

const ENVELOPE = new Set([
  'id',
  'user_id',
  'created_hlc',
  'updated_hlc',
  'device_id',
  'deleted_at',
  'server_updated_at',
  'field_hlc',
]);

const stampOf = (fh: Record<string, string>, key: string) => fh[key] ?? '';

/**
 * Merge a copy of a record received from the server (`remote`) into the stored one
 * (`local`), field by field: the newer stamp wins, map columns merge per key, and
 * `deleted_at` changes only when its own stamp is newer (a delete beats a concurrent edit
 * because edits never touch it; a restore needs a newer stamp than the delete; of two deletes the
 * later stamp's value wins). Returns
 * `local` itself when nothing would change, so callers can skip the write.
 *
 * Order-independent: merging A into B and B into A converge on the same values and stamps.
 */
export function mergeRecord<T extends MutableEnvelope>(local: T, remote: T, spec: MergeSpec): T {
  const l = local as unknown as Record<string, unknown>;
  const r = remote as unknown as Record<string, unknown>;
  const lfh = local.field_hlc;
  const rfh = remote.field_hlc;
  const leader = new Map<string, string>();
  for (const group of spec.groups) for (const member of group) leader.set(member, group[0]!);

  const out: Record<string, unknown> = { ...l };
  let changed = false;

  for (const key of Object.keys(r)) {
    if (ENVELOPE.has(key) || spec.maps.includes(key)) continue;
    const stamp = leader.get(key) ?? key;
    if (stampOf(rfh, stamp) > stampOf(lfh, stamp)) {
      out[key] = r[key];
      changed = true;
    }
  }

  for (const column of spec.maps) {
    const merged: Record<string, unknown> = { ...((l[column] ?? {}) as Record<string, unknown>) };
    const incoming = (r[column] ?? {}) as Record<string, unknown>;
    for (const sub of Object.keys(incoming)) {
      const stamp = `${column}.${sub}`;
      if (stampOf(rfh, stamp) > stampOf(lfh, stamp)) {
        merged[sub] = incoming[sub];
        changed = true;
      }
    }
    out[column] = merged;
  }

  const newerDelete = stampOf(rfh, 'deleted_at') > stampOf(lfh, 'deleted_at');
  if (local.deleted_at === null) {
    if (remote.deleted_at !== null && newerDelete) {
      out.deleted_at = remote.deleted_at;
      changed = true;
    }
  } else if (newerDelete) {
    // A restore (null), or a later delete of a row already deleted here: the newer stamp's value
    // wins, so devices that both deleted a row end on the same deleted_at.
    out.deleted_at = remote.deleted_at;
    changed = true;
  }

  const field_hlc: Record<string, string> = { ...lfh };
  let stamped = false;
  for (const [key, stamp] of Object.entries(rfh)) {
    if (stamp > stampOf(lfh, key)) {
      field_hlc[key] = stamp;
      stamped = true;
    }
  }
  if (!changed && !stamped) return local;

  const takeRemote = changed && remote.updated_hlc > local.updated_hlc;
  out.field_hlc = field_hlc;
  out.updated_hlc = takeRemote ? remote.updated_hlc : local.updated_hlc;
  out.device_id = takeRemote ? remote.device_id : local.device_id;
  return out as unknown as T;
}

/** The newest stamp a record carries: what a device must have seen before it stamps again. */
export function newestStamp(
  record: MutableEnvelope | { created_hlc: string; updated_hlc: string },
): string {
  let top = record.updated_hlc > record.created_hlc ? record.updated_hlc : record.created_hlc;
  const fh = (record as Partial<MutableEnvelope>).field_hlc;
  if (fh) for (const stamp of Object.values(fh)) if (stamp > top) top = stamp;
  return top;
}
