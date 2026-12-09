import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { createDb, loadRecordContext } from '.';
import { mergeRecord, MERGE_SPECS, type ListItem } from '../core';
import { sectionItems } from '../core/lists';
import {
  createListItem,
  deleteListItem,
  loadLists,
  putListItemBack,
  restoreListItem,
  setListOrder,
  updateListItem,
} from './lists';

const TODAY = '2026-12-08';
const USER = '0190aaaa-0000-7000-8000-0000000000aa';
let n = 0;
const dbs: ReturnType<typeof createDb>[] = [];
afterEach(async () => {
  for (const d of dbs.splice(0)) {
    d.close();
    await d.delete();
  }
});
async function setup() {
  const db = createDb(`lists-${n++}`);
  dbs.push(db);
  return { db, ctx: await loadRecordContext(db, USER) };
}
const book = { title: 'Atomic Habits', note: null, status: 'next' as const };

describe('list items', () => {
  it('adds items last in their section and queues them for sync', async () => {
    const { db, ctx } = await setup();
    const a = await createListItem(db, ctx, 'reading', book, TODAY);
    const b = await createListItem(db, ctx, 'reading', { ...book, title: 'B' }, TODAY);
    const idea = await createListItem(db, ctx, 'ideas', { ...book, title: 'I' }, TODAY);
    expect(b.sort_order).toBeGreaterThan(a.sort_order);
    expect(idea.sort_order).toBe(0);
    expect(await db.outbox.count()).toBe(3);
    const { items } = await loadLists(db);
    expect(sectionItems(items, 'reading', 'next').map((i) => i.title)).toEqual([
      'Atomic Habits',
      'B',
    ]);
  });

  it('refuses what the database would', async () => {
    const { db, ctx } = await setup();
    await expect(
      createListItem(db, ctx, 'reading', { ...book, title: ' ' }, TODAY),
    ).rejects.toThrow();
    await expect(
      createListItem(
        db,
        ctx,
        'reading',
        { ...book, status: 'finished', finished_on: '2026-12-09' },
        TODAY,
      ),
    ).rejects.toThrow();
  });

  it('finishing takes a day (today by default) and leaving Finished clears it', async () => {
    const { db, ctx } = await setup();
    const a = await createListItem(db, ctx, 'reading', book, TODAY);
    const done = await updateListItem(db, ctx, a.id, { ...book, status: 'finished' }, TODAY);
    expect(done?.finished_on).toBe(TODAY);
    const past = await updateListItem(
      db,
      ctx,
      a.id,
      { ...book, status: 'finished', finished_on: '2026-12-01' },
      TODAY,
    );
    expect(past?.finished_on).toBe('2026-12-01');
    const back = await updateListItem(db, ctx, a.id, { ...book, status: 'now' }, TODAY);
    expect(back?.finished_on).toBeNull();
    expect(back?.status).toBe('now');
  });

  it('stamps status and finished_on together, so the group merges as one', async () => {
    const { db, ctx } = await setup();
    const a = await createListItem(db, ctx, 'reading', { ...book, status: 'finished' }, TODAY);
    const edited = await updateListItem(
      db,
      ctx,
      a.id,
      { ...book, status: 'finished', finished_on: '2026-12-01' },
      TODAY,
    );
    expect(edited!.field_hlc.status).toBe(edited!.field_hlc.finished_on);
    expect(edited!.field_hlc.status! > a.field_hlc.status!).toBe(true);
    const moved = await updateListItem(db, ctx, a.id, { ...book, status: 'now' }, TODAY);
    expect(moved!.field_hlc.status).toBe(moved!.field_hlc.finished_on);
    const last = (await db.outbox.toArray()).at(-1)!;
    expect(last.fields).toEqual(expect.arrayContaining(['status', 'finished_on']));
  });

  it('puts a moved item last in its new section, and Undo puts it back', async () => {
    const { db, ctx } = await setup();
    const a = await createListItem(db, ctx, 'reading', book, TODAY);
    await createListItem(db, ctx, 'reading', { ...book, title: 'N', status: 'now' }, TODAY);
    const moved = await updateListItem(db, ctx, a.id, { ...book, status: 'now' }, TODAY);
    expect(moved!.sort_order).toBe(1);
    await putListItemBack(db, ctx, a);
    const again = await db.list_item.get(a.id);
    expect([again?.status, again?.sort_order]).toEqual(['next', a.sort_order]);
  });

  it('reorders by a fractional order', async () => {
    const { db, ctx } = await setup();
    const a = await createListItem(db, ctx, 'reading', book, TODAY);
    const b = await createListItem(db, ctx, 'reading', { ...book, title: 'B' }, TODAY);
    const c = await createListItem(db, ctx, 'reading', { ...book, title: 'C' }, TODAY);
    await setListOrder(db, ctx, c.id, (a.sort_order + b.sort_order) / 2);
    const { items } = await loadLists(db);
    expect(sectionItems(items, 'reading', 'next').map((i) => i.title)).toEqual([
      'Atomic Habits',
      'C',
      'B',
    ]);
  });

  it('deletes, lists in Recently deleted, restores, and saving a deleted item restores it', async () => {
    const { db, ctx } = await setup();
    const a = await createListItem(db, ctx, 'ideas', book, TODAY);
    expect(await deleteListItem(db, ctx, a.id)).not.toBeNull();
    expect(await deleteListItem(db, ctx, a.id)).toBeNull();
    let data = await loadLists(db);
    expect([data.items.length, data.deleted.length]).toEqual([0, 1]);
    await restoreListItem(db, ctx, a.id);
    data = await loadLists(db);
    expect([data.items.length, data.deleted.length]).toEqual([1, 0]);
    await deleteListItem(db, ctx, a.id);
    const saved = await updateListItem(db, ctx, a.id, { ...book, title: 'Renamed' }, TODAY);
    expect(saved?.deleted_at).toBeNull();
    expect(saved?.title).toBe('Renamed');
  });

  it('merges two devices field by field, and a delete beats an edit', async () => {
    const one = await setup();
    const two = await setup();
    const a = await createListItem(one.db, one.ctx, 'reading', book, TODAY);
    await two.db.list_item.put(a);
    const titled = await updateListItem(
      one.db,
      one.ctx,
      a.id,
      { ...book, title: 'New title' },
      TODAY,
    );
    const moved = await updateListItem(two.db, two.ctx, a.id, { ...book, status: 'now' }, TODAY);
    const spec = MERGE_SPECS.list_item;
    const merged = mergeRecord<ListItem>(titled!, moved!, spec);
    expect([merged.title, merged.status]).toEqual(['New title', 'now']);
    expect(mergeRecord<ListItem>(moved!, titled!, spec)).toEqual(merged);
    const gone = await deleteListItem(two.db, two.ctx, a.id);
    const both = mergeRecord<ListItem>(titled!, gone!, spec);
    expect(both.deleted_at).not.toBeNull();
  });
});
