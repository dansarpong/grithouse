import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { decryptEntry, encryptEntry } from '../core/journal-crypto';
import {
  createDb,
  createJournalEntry,
  keepBoth,
  keepCurrent,
  loadJournalEntries,
  loadRecordContext,
  turnOnJournal,
  undoKeepBoth,
  undoKeepCurrent,
  undoUseOther,
  updateJournalEntry,
  useOther,
  type GritDb,
} from '.';
import { keepLosingVersion } from './journal-conflict';
import type { Key } from '../core/journal-crypto';

const USER = '0190aaaa-0000-7000-8000-0000000000aa';
const TODAY = '2026-12-09';
let n = 0;
const dbs: GritDb[] = [];
afterEach(async () => {
  for (const d of dbs.splice(0)) {
    d.close();
    await d.delete();
  }
});

/** An entry with a kept other version beside it, as a pull leaves them. */
async function conflicted() {
  const db = createDb(`review-${n++}`);
  dbs.push(db);
  const ctx = await loadRecordContext(db, USER);
  const raw = await turnOnJournal(db, ctx, 'a long journal passphrase');
  const key: Key = { kid: 'k', key: raw };
  const current = await createJournalEntry(
    db,
    ctx,
    key,
    { title: 'Sunday notes', body: 'current text', tags: ['work'], local_date: TODAY },
    TODAY,
  );
  // The text another device saved from the same entry, as a pull finds it.
  const sealed = await encryptEntry(
    raw,
    { title: 'Sunday notes', body: 'the other text', tags: [] },
    current.id,
    { 'other-device': 1 },
  );
  const other = {
    ...current,
    body: sealed.body,
    enc: sealed.enc,
    field_hlc: { ...current.field_hlc, body: '000000000001-0000-other' },
  };
  await keepLosingVersion(db, ctx, current, other);
  const kept = (await db.journal_entry.toArray()).find((e) => e.conflict_of === current.id)!;
  const text = async (id: string) => decryptEntry(raw, (await db.journal_entry.get(id))!);
  return { db, ctx, key, current, kept, text };
}

describe('resolving a conflict', () => {
  it('Keep current deletes the other versions, and Undo brings them back', async () => {
    const { db, ctx, kept } = await conflicted();
    await keepCurrent(db, ctx, [kept.id]);
    expect((await db.journal_entry.get(kept.id))!.deleted_at).not.toBeNull();
    await undoKeepCurrent(db, ctx, [kept.id]);
    expect((await db.journal_entry.get(kept.id))!.deleted_at).toBeNull();
  });

  it('Use the other version swaps the text in and deletes the kept row; Undo puts it back', async () => {
    const { db, ctx, key, current, kept, text } = await conflicted();
    const other = await text(kept.id);
    const replaced = await text(current.id);
    await useOther(db, ctx, key, current.id, kept.id, other);
    expect((await text(current.id)).body).toBe('the other text');
    expect((await db.journal_entry.get(kept.id))!.deleted_at).not.toBeNull();
    await undoUseOther(db, ctx, key, current.id, kept.id, replaced);
    expect((await text(current.id)).body).toBe('current text');
    expect((await db.journal_entry.get(kept.id))!.deleted_at).toBeNull();
  });

  it('Keep both makes the other version an entry of its own, titled, and writes no XP', async () => {
    const { db, ctx, key, current, kept, text } = await conflicted();
    const before = await db.activity_event.count();
    const other = await text(kept.id);
    await keepBoth(db, ctx, key, kept.id, { ...other, title: 'Sunday notes (other version)' });
    const row = (await db.journal_entry.get(kept.id))!;
    expect(row.conflict_of).toBeNull();
    expect((await text(kept.id)).title).toBe('Sunday notes (other version)');
    expect((await text(current.id)).body).toBe('current text');
    expect(await db.activity_event.count()).toBe(before);
    expect((await loadJournalEntries(db)).map((e) => e.id)).toContain(kept.id);
  });

  it('Undo of Keep both restores the kept version', async () => {
    const { db, ctx, key, current, kept, text } = await conflicted();
    const before = (await db.journal_entry.get(kept.id))!;
    await keepBoth(db, ctx, key, kept.id, { ...(await text(kept.id)), title: 'x (other version)' });
    await undoKeepBoth(db, ctx, before);
    const row = (await db.journal_entry.get(kept.id))!;
    expect(row.conflict_of).toBe(current.id);
    expect((await text(kept.id)).body).toBe('the other text');
  });
});

describe('saving over a text that changed under the editor (plan rule 6)', () => {
  async function opened() {
    const db = createDb(`beside-${n++}`);
    dbs.push(db);
    const ctx = await loadRecordContext(db, USER);
    const raw = await turnOnJournal(db, ctx, 'a long journal passphrase');
    const key: Key = { kid: 'k', key: raw };
    const base = await createJournalEntry(
      db,
      ctx,
      key,
      { title: 'Sunday notes', body: 'what was opened', tags: [], local_date: TODAY },
      TODAY,
    );
    // Another device's edit of the same text, pulled while the editor is open.
    const sealed = await encryptEntry(
      raw,
      { title: 'Sunday notes', body: 'written on the laptop', tags: [] },
      base.id,
      { ...(base.enc as { vv: Record<string, number> }).vv, laptop: 1 },
    );
    await db.journal_entry.put({
      ...base,
      body: sealed.body,
      enc: sealed.enc,
      field_hlc: { ...base.field_hlc, body: '999999999999-0000-laptop' },
    });
    return { db, ctx, key, raw, base };
  }

  it('keeps the other device’s text as a version instead of replacing it unseen', async () => {
    const { db, ctx, key, raw, base } = await opened();
    const saved = await updateJournalEntry(
      db,
      ctx,
      key,
      base.id,
      { text: { title: 'Sunday notes', body: 'typed meanwhile', tags: [] }, base },
      TODAY,
    );
    expect(await decryptEntry(raw, saved!)).toMatchObject({ body: 'typed meanwhile' });
    const kept = (await db.journal_entry.toArray()).filter((e) => e.conflict_of === base.id);
    expect(kept).toHaveLength(1);
    expect(await decryptEntry(raw, kept[0]!)).toMatchObject({ body: 'written on the laptop' });
  });

  it('keeps nothing extra when the editor saw the stored text', async () => {
    const { db, ctx, key, base } = await opened();
    const shown = (await db.journal_entry.get(base.id))!;
    await updateJournalEntry(
      db,
      ctx,
      key,
      base.id,
      { text: { title: 'Sunday notes', body: 'after reading it', tags: [] }, base: shown },
      TODAY,
    );
    expect((await db.journal_entry.toArray()).filter((e) => e.conflict_of)).toHaveLength(0);
  });
});
