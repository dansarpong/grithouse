import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { renameTag, removeTag, restoreTag } from '../core/journal-tags';
import { decryptEntry, type Keyring } from '../core/journal-crypto';
import {
  createDb,
  createJournalEntry,
  loadRecordContext,
  turnOnJournal,
  updateJournalEntry,
  type GritDb,
} from '.';
import { countTagged, readTagJob, retagEntries, saveTagJob } from './journal-tags';

const USER = '0190aaaa-0000-7000-8000-0000000000bb';
const TODAY = '2026-12-09';
let n = 0;
const dbs: GritDb[] = [];
afterEach(async () => {
  for (const d of dbs.splice(0)) {
    d.close();
    await d.delete();
  }
});

async function journal(tagSets: string[][]) {
  const db = createDb(`tags-${n++}`);
  dbs.push(db);
  const ctx = await loadRecordContext(db, USER);
  const raw = await turnOnJournal(db, ctx, 'a long journal passphrase');
  const ring: Keyring = { current: { kid: 'k', key: raw }, previous: null };
  const rows = [];
  for (const [i, tags] of tagSets.entries())
    rows.push(
      await createJournalEntry(
        db,
        ctx,
        ring.current,
        { title: `Entry ${i}`, body: `body ${i}`, tags, local_date: `2026-12-0${i + 1}` },
        TODAY,
      ),
    );
  const read = async (id: string) => decryptEntry(raw, (await db.journal_entry.get(id))!);
  return { db, ctx, ring, rows, read, raw };
}

describe('retagEntries', () => {
  it('renames, merges and leaves the text and date alone', async () => {
    const { db, ctx, ring, rows, read } = await journal([['work', 'a'], ['job', 'work'], ['x']]);
    const edit = (t: readonly string[]) => renameTag(t, 'work', 'job');
    expect(await countTagged(db, ring, edit)).toBe(2);
    const r = await retagEntries(db, ctx, ring, edit);
    expect(r.changed).toHaveLength(2);
    expect(r.left).toBe(0);
    expect((await read(rows[0]!.id)).tags).toEqual(['job', 'a']);
    expect((await read(rows[1]!.id)).tags).toEqual(['job']);
    expect((await read(rows[2]!.id)).tags).toEqual(['x']);
    expect((await read(rows[0]!.id)).body).toBe('body 0');
    expect((await db.journal_entry.get(rows[0]!.id))!.local_date).toBe('2026-12-01');
    expect(await countTagged(db, ring, edit)).toBe(0);
  });

  it('earns no XP and keeps the tags column empty', async () => {
    const { db, ctx, ring } = await journal([['work']]);
    const before = await db.activity_event.count();
    await retagEntries(db, ctx, ring, (t) => removeTag(t, 'work'));
    expect(await db.activity_event.count()).toBe(before);
    expect((await db.journal_entry.toArray()).every((e) => e.tags.length === 0)).toBe(true);
  });

  it('grows the version vector like any text edit', async () => {
    const { db, ctx, ring, rows } = await journal([['work']]);
    const vv = async (id: string) =>
      ((await db.journal_entry.get(id))!.enc as { vv: Record<string, number> }).vv;
    const before = Object.values(await vv(rows[0]!.id)).reduce((a, b) => a + b, 0);
    await retagEntries(db, ctx, ring, (t) => renameTag(t, 'work', 'job'));
    const after = Object.values(await vv(rows[0]!.id)).reduce((a, b) => a + b, 0);
    expect(after).toBe(before + 1);
  });

  it('works in batches', async () => {
    const { db, ctx, ring } = await journal([['work'], ['work'], ['work']]);
    const edit = (t: readonly string[]) => removeTag(t, 'work');
    const first = await retagEntries(db, ctx, ring, edit, 2);
    expect(first.changed).toHaveLength(2);
    expect(first.left).toBe(1);
    expect((await retagEntries(db, ctx, ring, edit, 2)).left).toBe(0);
  });

  it('skips deleted entries and kept versions', async () => {
    const { db, ctx, ring, rows } = await journal([['work'], ['work']]);
    await db.journal_entry.update(rows[1]!.id, { deleted_at: new Date().toISOString() });
    const r = await retagEntries(db, ctx, ring, (t) => removeTag(t, 'work'));
    expect(r.changed).toEqual([rows[0]!.id]);
  });

  it('puts a removed tag back only on the entries given, and never past 10', async () => {
    const { db, ctx, ring, rows, read } = await journal([['work', 'a'], ['work']]);
    const gone = await retagEntries(db, ctx, ring, (t) => removeTag(t, 'work'));
    const only = new Set([gone.changed[0]!]);
    await retagEntries(db, ctx, ring, (t) => restoreTag(t, 'work'), 20, only);
    const back = [...(await read(rows[0]!.id)).tags, ...(await read(rows[1]!.id)).tags];
    expect(back.filter((t) => t === 'work')).toHaveLength(1);
  });

  it('keeps a text edited on another device', async () => {
    const { db, ctx, ring, rows, read } = await journal([['work']]);
    const id = rows[0]!.id;
    await updateJournalEntry(
      db,
      ctx,
      ring.current,
      id,
      { text: { title: 'Entry 0', body: 'edited elsewhere', tags: ['work'] }, noXp: true },
      TODAY,
    );
    await retagEntries(db, ctx, ring, (t) => renameTag(t, 'work', 'job'));
    expect((await read(id)).body).toBe('edited elsewhere');
    expect((await read(id)).tags).toEqual(['job']);
  });
});

describe('the job marker', () => {
  it('is saved, read and cleared', async () => {
    const { db } = await journal([]);
    expect(await readTagJob(db)).toBeNull();
    await saveTagJob(db, { kind: 'rename', from: 'work', to: 'job', total: 3 });
    expect(await readTagJob(db)).toEqual({ kind: 'rename', from: 'work', to: 'job', total: 3 });
    await saveTagJob(db, null);
    expect(await readTagJob(db)).toBeNull();
  });
});
