import {
  HlcDriftError,
  isCursor,
  MERGE_SPECS,
  mergeRecord,
  newestStamp,
  PURGE_AFTER_DAYS,
  restamp,
  TABLE_KINDS,
  type Envelope,
  type MutableEnvelope,
  type MutableTableName,
  type PendingRecord,
  type PullCursor,
  type RecordContext,
  type TableName,
} from '../core';
import { adoptStoredClock, saveClock } from './device';
import type { GritDb, OutboxEntry } from './schema';

const CURSOR_KEY = 'pull_cursor';
const LAST_SYNCED_KEY = 'last_synced';
/** Bumped whenever a pull changed stored rows; every tab watches it to reload what it shows. */
export const PULL_REV_KEY = 'pull_rev';

/** A row as the server returned it, with the table it came from. */
export interface PulledRow {
  table: TableName;
  row: Record<string, unknown>;
}

export async function readCursor(db: GritDb): Promise<PullCursor | null> {
  const value = (await db.meta.get(CURSOR_KEY))?.value;
  return isCursor(value) ? value : null;
}

export async function writeCursor(db: GritDb, cursor: PullCursor): Promise<void> {
  await db.meta.put({ key: CURSOR_KEY, value: cursor });
}

/** ISO time of the last sync that went all the way through, or null on a device that never synced. */
export async function readLastSynced(db: GritDb): Promise<string | null> {
  const value = (await db.meta.get(LAST_SYNCED_KEY))?.value;
  return typeof value === 'string' ? value : null;
}

export async function writeLastSynced(db: GritDb, iso: string): Promise<void> {
  await db.meta.put({ key: LAST_SYNCED_KEY, value: iso });
}

const QUARANTINE_BUILD_KEY = 'quarantine_retry_build';

/**
 * The server may refuse a change because of a bug a later release fixes, so set-aside changes
 * are tried again once per app build: each goes back in the outbox and the quarantine entry is
 * cleared. A change that is refused again is set aside again. Returns how many were queued.
 */
export async function requeueQuarantined(db: GritDb, build: string): Promise<number> {
  return db.transaction(
    'rw',
    db.tables.filter(
      (t) => t.name in TABLE_KINDS || ['outbox', 'quarantine', 'meta'].includes(t.name),
    ),
    async () => {
      if ((await db.meta.get(QUARANTINE_BUILD_KEY))?.value === build) return 0;
      await db.meta.put({ key: QUARANTINE_BUILD_KEY, value: build });
      let queued = 0;
      for (const q of await db.quarantine.toArray()) {
        const row = await tableOf(db, q.table).get(q.record_id);
        await db.quarantine.delete(q.seq!);
        if (!row) continue;
        await db.outbox.add({
          table: q.table,
          record_id: q.record_id,
          op: 'put',
          fields: ['*'],
          hlc: row.updated_hlc,
          created_at: new Date().toISOString(),
          attempts: 0,
          last_error: null,
        });
        queued++;
      }
      return queued;
    },
  );
}

export async function quarantinedCount(db: GritDb): Promise<number> {
  return db.quarantine.count();
}

type Row = Envelope & Record<string, unknown>;
const tableOf = (db: GritDb, table: TableName) =>
  db[table] as unknown as import('dexie').Table<Row, string>;

/** The rows an outbox batch stands for, as they are stored now. Records that are gone are dropped from the outbox. */
export async function loadRowsFor(
  db: GritDb,
  groups: readonly PendingRecord<OutboxEntry>[],
): Promise<{ group: PendingRecord<OutboxEntry>; row: Row }[]> {
  const items: { group: PendingRecord<OutboxEntry>; row: Row }[] = [];
  const gone: number[] = [];
  for (const group of groups) {
    const row = await tableOf(db, group.table).get(group.record_id);
    if (row) items.push({ group, row });
    else for (const e of group.entries) if (e.seq !== undefined) gone.push(e.seq);
  }
  if (gone.length) await db.outbox.bulkDelete(gone);
  return items;
}

/**
 * The server took these records: their outbox entries go, and so does any earlier quarantine of
 * them. An edit made after the row was read has a later entry, which stays.
 */
export async function markPushed(
  db: GritDb,
  groups: readonly PendingRecord<OutboxEntry>[],
): Promise<void> {
  await db.transaction('rw', db.outbox, db.quarantine, async () => {
    const seqs = groups.flatMap((g) => g.entries.map((e) => e.seq!));
    await db.outbox.bulkDelete(seqs);
    for (const g of groups)
      await db.quarantine.where('[table+record_id]').equals([g.table, g.record_id]).delete();
  });
}

/** Set a refused record aside: its outbox entries are dropped so it is never retried as it stands. */
export async function quarantine(
  db: GritDb,
  group: PendingRecord<OutboxEntry>,
  failure: { code: string | null; message: string },
  at: string,
): Promise<void> {
  await db.transaction('rw', db.outbox, db.quarantine, async () => {
    await db.outbox.bulkDelete(group.entries.map((e) => e.seq!));
    await db.quarantine.where('[table+record_id]').equals([group.table, group.record_id]).delete();
    await db.quarantine.add({
      table: group.table,
      record_id: group.record_id,
      code: failure.code,
      message: failure.message.slice(0, 500),
      at,
    });
  });
}

export async function noteAttempt(
  db: GritDb,
  groups: readonly PendingRecord<OutboxEntry>[],
  error: string,
): Promise<void> {
  await db.transaction('rw', db.outbox, async () => {
    for (const g of groups)
      for (const e of g.entries)
        await db.outbox.update(e.seq!, {
          attempts: e.attempts + 1,
          last_error: error.slice(0, 200),
        });
  });
}

/**
 * Give a record whose stamps the server refused fresh ones, inside a transaction that shares the
 * device clock with other tabs. Returns the stored row, or null when it had no stale stamp.
 */
export async function restampStored(
  db: GritDb,
  ctx: RecordContext,
  table: TableName,
  id: string,
  now: number,
): Promise<Row | null> {
  return db.transaction('rw', tableOf(db, table), db.meta, async () => {
    await adoptStoredClock(db, ctx);
    const current = await tableOf(db, table).get(id);
    if (!current) return null;
    const next = restamp(current, now, () => ctx.clock.now());
    if (!next) return current;
    await tableOf(db, table).put(next);
    await saveClock(db, ctx);
    return next;
  });
}

export interface ApplyResult {
  applied: number;
  /** Rows whose stamp is further ahead than this device tolerates: stored, but they don't move its clock. */
  clamped: number;
  /** Rows that don't belong to this account: dropped. */
  rejected: number;
}

/**
 * Store a page of pulled rows. Editable rows merge per field into the stored copy, append-only
 * rows are added when missing. A stamp too far ahead of the wall clock (`HlcDriftError`) is
 * clamped rather than failing the pull: the row is stored and the clock is left alone.
 */
export async function applyPulled(
  db: GritDb,
  ctx: RecordContext,
  rows: readonly PulledRow[],
): Promise<ApplyResult> {
  const result: ApplyResult = { applied: 0, clamped: 0, rejected: 0 };
  await db.transaction(
    'rw',
    db.tables.filter((t) => t.name in TABLE_KINDS || t.name === 'meta'),
    async () => {
      await adoptStoredClock(db, ctx);
      for (const { table, row: raw } of rows) {
        const remote = { ...raw } as unknown as Row;
        delete remote.server_updated_at;
        if (remote.user_id !== ctx.userId) {
          result.rejected++;
          continue;
        }
        try {
          ctx.clock.receive(newestStamp(remote as unknown as MutableEnvelope));
        } catch (e) {
          if (
            !(e instanceof HlcDriftError) &&
            !(e instanceof Error && /Invalid HLC/.test(e.message))
          )
            throw e;
          result.clamped++;
        }
        const store = tableOf(db, table);
        const local = await store.get(remote.id);
        if (!local) {
          await store.put(remote);
          result.applied++;
        } else if (TABLE_KINDS[table] === 'mutable') {
          const merged = mergeRecord(
            local as unknown as MutableEnvelope,
            remote as unknown as MutableEnvelope,
            MERGE_SPECS[table as MutableTableName],
          );
          if (merged !== (local as unknown)) {
            await store.put(merged as unknown as Row);
            result.applied++;
          }
        }
      }
      if (result.applied > 0)
        await db.meta.put({ key: PULL_REV_KEY, value: Date.now() + Math.random() });
      await saveClock(db, ctx);
    },
  );
  return result;
}

/**
 * Hard-delete tombstones older than 30 days (conflict rule 5), with a deleted habit's schedule
 * versions and check-ins. A tombstone with a change still waiting to be sent stays until it is.
 */
export async function purgeTombstones(db: GritDb, now: Date): Promise<number> {
  const cutoff = new Date(now.getTime() - PURGE_AFTER_DAYS * 86_400_000).toISOString();
  let purged = 0;
  const mutable = (Object.keys(TABLE_KINDS) as TableName[]).filter(
    (t) => TABLE_KINDS[t] === 'mutable',
  );
  await db.transaction(
    'rw',
    db.tables.filter((t) => t.name in TABLE_KINDS || t.name === 'outbox'),
    async () => {
      for (const table of mutable) {
        const old = await tableOf(db, table).where('deleted_at').below(cutoff).primaryKeys();
        for (const id of old) {
          if ((await db.outbox.where('[table+record_id]').equals([table, id]).count()) > 0)
            continue;
          if (table === 'habit') {
            await db.habit_schedule.where('habit_id').equals(id).delete();
            await db.checkin.where('[habit_id+local_date]').between([id, ''], [id, '￿']).delete();
          }
          await tableOf(db, table).delete(id);
          purged++;
        }
      }
    },
  );
  return purged;
}
