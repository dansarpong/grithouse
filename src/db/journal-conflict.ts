import { createRecord, type JournalEntry, type RecordContext } from '../core';
import { keptVersionId } from '../core/journal';
import type { GritDb } from './schema';
import { writeRecord } from './write';

/**
 * Keep the losing text of a conflict (plan rule 6) as an entry of its own marked by `conflict_of`.
 * It carries the loser's ciphertext untouched, so it needs no key, and its id is derived from the
 * entry and the loser's stamp, so every device that finds the conflict writes the same row. Runs inside
 * a pull's transaction, so it must not await anything but IndexedDB. Returns whether a row was added.
 */
export async function keepLosingVersion(
  db: GritDb,
  ctx: RecordContext,
  current: JournalEntry,
  loser: JournalEntry,
): Promise<boolean> {
  const id = keptVersionId(current.id, loser.field_hlc.body ?? '');
  if (await db.journal_entry.get(id)) return false;
  const bound = (loser.enc as { aid?: unknown }).aid;
  await writeRecord(db, ctx, 'journal_entry', () => ({
    record: createRecord<JournalEntry>(
      { ...ctx, newId: () => id },
      {
        local_date: loser.local_date,
        body: loser.body,
        enc: loser.enc,
        tags: loser.tags,
        // The entry the ciphertext is bound to, so a version of a version still decrypts.
        conflict_of: typeof bound === 'string' ? bound : current.id,
      },
    ),
    fields: ['*'],
  }));
  return true;
}
