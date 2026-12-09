import {
  canonicalTs,
  HlcDriftError,
  isCursor,
  MERGE_SPECS,
  mergeRecord,
  newestStamp,
  parseHlc,
  PURGE_AFTER_DAYS,
  restamp,
  TABLE_KINDS,
  type Envelope,
  type JournalEntry,
  type MutableEnvelope,
  type MutableTableName,
  type PendingRecord,
  type PullCursor,
  type RecordContext,
  type TableName,
} from '../core';
import { journalLoser } from '../core/journal';
import { adoptStoredClock, saveClock } from './device';
import { keepLosingVersion } from './journal-conflict';
import type { GritDb, OutboxEntry } from './schema';

const CURSOR_KEY = 'pull_cursor';
const LAST_SYNCED_KEY = 'last_synced';
export const LAST_PULLED_KEY = 'last_pulled';
/** Bumped whenever a pull changed stored rows; every tab watches it to reload what it shows. */
export const PULL_REV_KEY = 'pull_rev';

/** A row as the server returned it, with the table it came from. */
export interface PulledRow {
  table: TableName;
  row: Record<string, unknown>;
  /** The server's `server_updated_at` for the row, as the pull returned it. */
  ts?: string;
}

const TOMBSTONES_KEY = 'tombstone_seen';
const PURGED_KEY = 'purged_habits';
/** How long past its purge time a purged habit is remembered: the server's daily job may run late. */
const PURGED_MARGIN_DAYS = 2;

type SeenMap = Record<string, string>;

/** Habits purged or skipped here, with the server time their tombstone was last seen. */
async function readPurgedHabits(db: GritDb): Promise<SeenMap> {
  const value = (await db.meta.get(PURGED_KEY))?.value;
  return value && typeof value === 'object' ? (value as SeenMap) : {};
}

async function readSeen(db: GritDb): Promise<SeenMap> {
  const value = (await db.meta.get(TOMBSTONES_KEY))?.value;
  return value && typeof value === 'object' ? (value as SeenMap) : {};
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

/**
 * A pull that read every page has finished. The value is a fresh token, not a time: a tab tells
 * "pulled since I opened" by the token having changed, whatever the clocks say.
 */
export async function writeLastPulled(db: GritDb): Promise<void> {
  await db.meta.put({ key: LAST_PULLED_KEY, value: `${Date.now()}-${Math.random()}` });
}

export async function readLastPulled(db: GritDb): Promise<string | null> {
  const value = (await db.meta.get(LAST_PULLED_KEY))?.value;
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
  /** Append-only ids the server holds under another id: their local copies go in the same transaction. */
  dropped: { table: TableName; ids: readonly string[] } | null = null,
): Promise<void> {
  const stores = [
    db.outbox,
    db.quarantine,
    db.meta,
    ...(dropped ? [tableOf(db, dropped.table)] : []),
  ];
  await db.transaction('rw', stores, async () => {
    const seqs = groups.flatMap((g) => g.entries.map((e) => e.seq!));
    await db.outbox.bulkDelete(seqs);
    for (const g of groups)
      await db.quarantine.where('[table+record_id]').equals([g.table, g.record_id]).delete();
    if (dropped?.ids.length) await dropLocalRows(db, dropped.table, dropped.ids);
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

/** Remove local copies of append-only rows the server holds under another id (same activity source). */
export async function dropLocalRows(
  db: GritDb,
  table: TableName,
  ids: readonly string[],
): Promise<void> {
  await tableOf(db, table).bulkDelete([...ids]);
  if (ids.length) await db.meta.put({ key: PULL_REV_KEY, value: Date.now() + Math.random() });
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
  purgeBefore?: string,
): Promise<ApplyResult> {
  const result: ApplyResult = { applied: 0, clamped: 0, rejected: 0 };
  await db.transaction(
    'rw',
    db.tables.filter((t) => t.name in TABLE_KINDS || t.name === 'meta' || t.name === 'outbox'),
    async () => {
      await adoptStoredClock(db, ctx);
      const seen = await readSeen(db);
      let seenChanged = false;
      // Habits whose tombstone is past the cutoff and unknown here: their schedule versions and
      // check-ins, in this page or stored from an earlier one, are never kept (the purge removes them).
      const purged = new Set<string>();
      // The same habits, kept in `meta` until the server's own purge has surely run: a child that
      // arrives on a later pull (one newer than its tombstone) is swept at the next purge pass.
      const gone = await readPurgedHabits(db);
      let goneChanged = false;
      if (purgeBefore) {
        for (const { table, row: raw, ts } of rows) {
          if (table !== 'habit' || raw.deleted_at === null || raw.deleted_at === undefined)
            continue;
          if (!ts || canonicalTs(ts) >= purgeBefore) continue;
          if (raw.user_id === ctx.userId && !(await db.habit.get(raw.id as string))) {
            purged.add(raw.id as string);
            const at = canonicalTs(ts);
            if (at > (gone[raw.id as string] ?? '')) {
              gone[raw.id as string] = at;
              goneChanged = true;
            }
          }
        }
        for (const id of purged) {
          await db.habit_schedule.where('habit_id').equals(id).delete();
          await db.checkin
            .where('[habit_id+local_date]')
            .between([id, ''], [id, '\uffff'])
            .delete();
        }
      }
      // A habit that comes back live (restored elsewhere) is no longer purged.
      for (const { table, row: raw } of rows) {
        if (table === 'habit' && raw.deleted_at == null && (raw.id as string) in gone) {
          delete gone[raw.id as string];
          goneChanged = true;
        }
      }
      for (const { table, row: raw, ts } of rows) {
        // A child of a habit purged here whose habit isn't stored: stored all the same (a restored
        // habit may be on a later page, and its children are not sent again), but not counted, so it
        // doesn't make every tab reload. The sweep after a complete pull removes those still parentless.
        let orphan = false;
        if (table === 'habit_schedule' || table === 'checkin') {
          const parent = raw.habit_id as string;
          if (purged.has(parent)) continue;
          orphan = parent in gone && !(await db.habit.get(parent));
        }
        const remote = { ...raw } as unknown as Row;
        const serverTs = ts ? canonicalTs(ts) : null;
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
        // The overlap re-sends a tombstone every pull until the server's own purge runs. One already
        // past the cutoff that this device has purged (or never had) isn't stored or tracked again.
        if (
          !local &&
          purgeBefore &&
          serverTs &&
          TABLE_KINDS[table] === 'mutable' &&
          remote.deleted_at !== null &&
          serverTs < purgeBefore
        )
          continue;
        if (TABLE_KINDS[table] === 'mutable') {
          // The server purges a tombstone 30 days after the time it last changed, on its own clock:
          // remember that time, so the device never purges on its (maybe wrong) clock.
          const key = `${table}:${remote.id}`;
          if (remote.deleted_at !== null && serverTs && serverTs > (seen[key] ?? '')) {
            seen[key] = serverTs;
            seenChanged = true;
          }
        }
        if (!local) {
          await store.put(remote);
          if (!orphan) result.applied++;
        } else if (TABLE_KINDS[table] === 'mutable') {
          // Plan rule 6: two devices edited one journal entry. The later text becomes current by the
          // merge below; the other is kept as a version of the entry, not dropped.
          if (table === 'journal_entry') {
            const mine = local as unknown as JournalEntry;
            const loser = journalLoser(mine, remote as unknown as JournalEntry);
            if (loser && (await keepLosingVersion(db, ctx, mine, loser))) result.applied++;
          }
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
      if (seenChanged) await db.meta.put({ key: TOMBSTONES_KEY, value: seen });
      if (goneChanged) await db.meta.put({ key: PURGED_KEY, value: gone });
      if (result.applied > 0)
        await db.meta.put({ key: PULL_REV_KEY, value: Date.now() + Math.random() });
      await saveClock(db, ctx);
    },
  );
  return result;
}

const SERVER_OFFSET_KEY = 'server_offset_ms';

/** How far the server's clock is ahead of this device's, as of the last pull; null before the first. */
export async function readServerOffset(db: GritDb): Promise<number | null> {
  const value = (await db.meta.get(SERVER_OFFSET_KEY))?.value;
  return typeof value === 'number' ? value : null;
}

export async function writeServerOffset(db: GritDb, ms: number): Promise<void> {
  await db.meta.put({ key: SERVER_OFFSET_KEY, value: ms });
}

/**
 * Hard-delete tombstones 30 days after the server last saw them (conflict rule 5), with a deleted
 * habit's schedule versions and check-ins. Both times are the server's: `server_updated_at` as
 * pulled, and `serverNow`, the device clock corrected by the offset the last pull measured, so a
 * wrong phone clock purges nothing early and an idle account still purges on time. A tombstone
 * with a change still waiting to be sent stays until it is, and one never seen coming back from
 * the server stays.
 */
export function purgeCutoff(serverNow: Date): string {
  return new Date(serverNow.getTime() - PURGE_AFTER_DAYS * 86_400_000).toISOString();
}

/** When the server last saw each tombstone, keyed `table:id`. */
export async function readTombstoneSeen(db: GritDb): Promise<Record<string, string>> {
  return readSeen(db);
}

/** Links of a goal or habit that is gone: they count nothing, and the server purges them too. */
async function dropLinksOf(db: GritDb, field: 'goal_id' | 'habit_id', id: string) {
  const links = await db.habit_goal_link.where(field).equals(id).toArray();
  for (const l of links) {
    if ((await db.outbox.where('[table+record_id]').equals(['habit_goal_link', l.id]).count()) > 0)
      continue;
    await db.habit_goal_link.delete(l.id);
  }
}

/**
 * After a complete pull, links whose goal or habit row isn't stored and that have nothing waiting
 * to be sent: what the server's grace period handed a fresh device, or what a purge skipped while
 * a change was queued. A link younger than a day may only be ahead of its goal, so it waits.
 */
async function sweepOrphanLinks(db: GritDb, serverNow: Date) {
  const young = serverNow.getTime() - 86_400_000;
  for (const l of await db.habit_goal_link.toArray()) {
    if (parseHlc(l.updated_hlc).physical >= young) continue;
    if ((await db.goal.get(l.goal_id)) && (await db.habit.get(l.habit_id))) continue;
    if ((await db.outbox.where('[table+record_id]').equals(['habit_goal_link', l.id]).count()) > 0)
      continue;
    await db.habit_goal_link.delete(l.id);
  }
}

export async function purgeTombstones(db: GritDb, serverNow: Date): Promise<number> {
  const cutoff = purgeCutoff(serverNow);
  let purged = 0;
  await db.transaction(
    'rw',
    db.tables.filter((t) => t.name in TABLE_KINDS || t.name === 'outbox' || t.name === 'meta'),
    async () => {
      const seen = await readSeen(db);
      const gone = await readPurgedHabits(db);
      let goneChanged = false;
      let changed = false;
      for (const [key, ts] of Object.entries(seen)) {
        const [table, id] = key.split(':') as [TableName, string];
        const row = (await tableOf(db, table).get(id)) as { deleted_at: string | null } | undefined;
        if (!row || row.deleted_at === null) {
          delete seen[key];
          changed = true;
          continue;
        }
        if (ts >= cutoff) continue;
        if ((await db.outbox.where('[table+record_id]').equals([table, id]).count()) > 0) continue;
        if (table === 'habit') {
          gone[id] = ts;
          goneChanged = true;
          await db.habit_schedule.where('habit_id').equals(id).delete();
          await db.checkin.where('[habit_id+local_date]').between([id, ''], [id, '￿']).delete();
        }
        await tableOf(db, table).delete(id);
        if (table === 'goal') await dropLinksOf(db, 'goal_id', id);
        if (table === 'project') await db.task.where('project_id').equals(id).delete();
        if (table === 'habit') await dropLinksOf(db, 'habit_id', id);
        delete seen[key];
        changed = true;
        purged++;
      }
      // Children of a purged habit that came in after it (newer than their tombstone) go too; a habit
      // that is live again is forgotten, and so is one whose server purge is long done.
      const forget = purgeCutoff(new Date(serverNow.getTime() - PURGED_MARGIN_DAYS * 86_400_000));
      for (const [id, ts] of Object.entries(gone)) {
        const habit = await db.habit.get(id);
        if (habit && habit.deleted_at === null) {
          delete gone[id];
          goneChanged = true;
        } else if (!habit) {
          await dropLinksOf(db, 'habit_id', id);
          await db.habit_schedule.where('habit_id').equals(id).delete();
          await db.checkin
            .where('[habit_id+local_date]')
            .between([id, ''], [id, '\uffff'])
            .delete();
          if (ts < forget) {
            delete gone[id];
            goneChanged = true;
          }
        }
      }
      await sweepOrphanLinks(db, serverNow);
      if (goneChanged) await db.meta.put({ key: PURGED_KEY, value: gone });
      if (changed) await db.meta.put({ key: TOMBSTONES_KEY, value: seen });
      if (purged > 0) await db.meta.put({ key: PULL_REV_KEY, value: Date.now() + Math.random() });
    },
  );
  return purged;
}
