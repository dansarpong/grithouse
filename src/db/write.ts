import type { EntityMap, RecordContext, TableName } from '../core';
import { saveClock } from './device';
import type { GritDb, OutboxOp } from './schema';

/**
 * Save a record locally and queue it for sync in one transaction. IndexedDB is
 * written first; sync runs later in the background (M3).
 */
export async function putWithOutbox<T extends TableName>(
  db: GritDb,
  ctx: RecordContext,
  table: T,
  record: EntityMap[T],
  fields: string[],
  op: OutboxOp = 'put',
): Promise<void> {
  await db.transaction('rw', db[table], db.outbox, db.meta, async () => {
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
  });
}

export async function pendingCount(db: GritDb): Promise<number> {
  return db.outbox.count();
}
