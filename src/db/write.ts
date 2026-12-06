import type { AppendOnlyTableName, Change, EntityMap, RecordContext, TableName } from '../core';
import { adoptStoredClock, saveClock } from './device';
import type { GritDb, OutboxOp } from './schema';

/**
 * Save a record locally and queue it for sync in one transaction. IndexedDB is
 * written first; sync runs later in the background (M3).
 *
 * `build` stamps the record (createRecord, updateRecord, setDeleted...). It runs inside
 * the transaction, after the stored clock is read, so two tabs of one device never
 * issue the same or an out-of-order stamp: IndexedDB runs their read-write
 * transactions one after the other.
 */
export async function writeRecord<T extends TableName>(
  db: GritDb,
  ctx: RecordContext,
  table: T,
  build: () => Change<EntityMap[T]>,
  op: OutboxOp = 'put',
): Promise<EntityMap[T]> {
  return db.transaction('rw', db[table], db.outbox, db.meta, async () => {
    await adoptStoredClock(db, ctx);
    const { record, fields } = build();
    if (fields.length === 0) return record;
    await (db[table] as unknown as { put(r: unknown): Promise<unknown> }).put(record);
    await db.outbox.add({
      table,
      record_id: record.id,
      op,
      fields,
      hlc: record.updated_hlc,
      created_at: new Date().toISOString(),
      attempts: 0,
      last_error: null,
    });
    await saveClock(db, ctx);
    return record;
  });
}

/** Append-only tables only; the outbox entry is a plain put that sync pushes with ignore-duplicates. */
export async function appendRecord<T extends AppendOnlyTableName>(
  db: GritDb,
  ctx: RecordContext,
  table: T,
  build: () => EntityMap[T],
): Promise<EntityMap[T]> {
  return writeRecord(db, ctx, table, () => ({ record: build(), fields: ['*'] }));
}

export async function pendingCount(db: GritDb): Promise<number> {
  return db.outbox.count();
}
