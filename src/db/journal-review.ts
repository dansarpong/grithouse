import { updateRecord, type JournalEntry, type RecordContext } from '../core';
import type { EntryText, Key } from '../core/journal-crypto';
import { deleteJournalEntry, restoreJournalEntry, updateJournalEntry } from './journal';
import type { GritDb } from './schema';
import { writeRecord } from './write';

/** Edited on two devices, "Keep current": every other version is deleted. */
export async function keepCurrent(db: GritDb, ctx: RecordContext, others: string[]) {
  for (const id of others) await deleteJournalEntry(db, ctx, id);
}

export async function undoKeepCurrent(db: GritDb, ctx: RecordContext, others: string[]) {
  for (const id of others) await restoreJournalEntry(db, ctx, id);
}

/** "Use the other version": its text becomes the entry's and the kept row goes. */
export async function useOther(
  db: GritDb,
  ctx: RecordContext,
  key: Key,
  entryId: string,
  otherId: string,
  otherText: EntryText,
) {
  await updateJournalEntry(db, ctx, key, entryId, { text: otherText, noXp: true }, '0000-00-00');
  await deleteJournalEntry(db, ctx, otherId);
}

export async function undoUseOther(
  db: GritDb,
  ctx: RecordContext,
  key: Key,
  entryId: string,
  otherId: string,
  replacedText: EntryText,
) {
  await updateJournalEntry(db, ctx, key, entryId, { text: replacedText, noXp: true }, '0000-00-00');
  await restoreJournalEntry(db, ctx, otherId);
}

/** "Keep both": the other version becomes an entry of its own with the new title. */
export async function keepBoth(
  db: GritDb,
  ctx: RecordContext,
  key: Key,
  otherId: string,
  text: EntryText,
) {
  await updateJournalEntry(db, ctx, key, otherId, { text, noXp: true }, '0000-00-00');
}

/** Undo of Keep both: the row goes back to what it was (a version of the entry). */
export async function undoKeepBoth(db: GritDb, ctx: RecordContext, before: JournalEntry) {
  await db.transaction('rw', [db.journal_entry, db.outbox, db.meta], async () => {
    const current = await db.journal_entry.get(before.id);
    if (!current) return;
    await writeRecord(db, ctx, 'journal_entry', () =>
      updateRecord(ctx, current, {
        body: before.body,
        enc: before.enc,
        tags: before.tags,
        conflict_of: before.conflict_of,
      }),
    );
  });
}
