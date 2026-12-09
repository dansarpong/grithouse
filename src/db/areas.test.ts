import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { createDb, loadRecordContext } from '.';
import { createArea, deleteArea, loadAreaData, moveArea, restoreArea, updateArea } from './areas';
import { earnFreeze, loadFreezeDevice, loadFreezeEvents, spendFreeze, undoFreeze } from './freezes';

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
  const db = createDb(`areas-${n++}`);
  dbs.push(db);
  return { db, ctx: await loadRecordContext(db, USER) };
}

describe('areas', () => {
  it('creates in order, refuses a duplicate name, a bad icon and a ninth area', async () => {
    const { db, ctx } = await setup();
    await createArea(db, ctx, { name: 'Health', icon: 'sun' });
    await createArea(db, ctx, { name: 'Craft', icon: 'pen' });
    expect((await loadAreaData(db)).areas.map((a) => a.name)).toEqual(['Health', 'Craft']);
    await expect(createArea(db, ctx, { name: ' health ', icon: 'sun' })).rejects.toThrow();
    await expect(createArea(db, ctx, { name: 'X', icon: 'nope' })).rejects.toThrow();
    for (let i = 0; i < 6; i++) await createArea(db, ctx, { name: `A${i}`, icon: 'sun' });
    await expect(createArea(db, ctx, { name: 'Ninth', icon: 'sun' })).rejects.toThrow();
  });

  it('renames, moves, and queues each write', async () => {
    const { db, ctx } = await setup();
    const a = await createArea(db, ctx, { name: 'Health', icon: 'sun' });
    const b = await createArea(db, ctx, { name: 'Craft', icon: 'pen' });
    await updateArea(db, ctx, a.id, { name: 'Body', icon: 'moon' });
    expect(await moveArea(db, ctx, b.id, -1)).toBe(true);
    expect(await moveArea(db, ctx, b.id, -1)).toBe(false);
    expect((await loadAreaData(db)).areas.map((x) => x.name)).toEqual(['Craft', 'Body']);
    expect(await db.outbox.count()).toBe(4);
  });

  it('deletes to a tombstone and restores, under a free name when the old one is taken', async () => {
    const { db, ctx } = await setup();
    const a = await createArea(db, ctx, { name: 'Health', icon: 'sun' });
    await deleteArea(db, ctx, a.id);
    expect((await loadAreaData(db)).deleted.map((x) => x.name)).toEqual(['Health']);
    await createArea(db, ctx, { name: 'health', icon: 'sun' });
    const back = await restoreArea(db, ctx, a.id);
    expect(back?.name).toBe('Health 2');
    expect((await loadAreaData(db)).areas).toHaveLength(2);
  });

  it('refuses to restore into a full list', async () => {
    const { db, ctx } = await setup();
    const a = await createArea(db, ctx, { name: 'Gone', icon: 'sun' });
    await deleteArea(db, ctx, a.id);
    for (let i = 0; i < 8; i++) await createArea(db, ctx, { name: `A${i}`, icon: 'sun' });
    await expect(restoreArea(db, ctx, a.id)).rejects.toThrow();
  });
});

describe('freezes', () => {
  it('earns once per week, spends, and undoes with an unspent event', async () => {
    const { db, ctx } = await setup();
    expect(await earnFreeze(db, ctx, '2026-11-30', '2026-12-07')).toEqual({
      kind: 'earned',
      balance: 1,
    });
    expect((await earnFreeze(db, ctx, '2026-11-30', '2026-12-07')).kind).toBe('known');
    expect(await spendFreeze(db, ctx, '2026-12-04', '2026-12-07')).toEqual({ ok: true, left: 0 });
    expect((await spendFreeze(db, ctx, '2026-12-03', '2026-12-07')).ok).toBe(false);
    expect(await undoFreeze(db, ctx, '2026-12-04', '2026-12-07')).toBe(true);
    expect((await spendFreeze(db, ctx, '2026-12-04', '2026-12-07')).ok).toBe(true);
    expect((await loadFreezeEvents(db)).map((e) => e.kind)).toEqual([
      'earned',
      'spent',
      'unspent',
      'spent',
    ]);
    expect((await loadFreezeDevice(db)).judged).toBe('2026-11-30');
  });

  it('writes nothing for a perfect week at three freezes', async () => {
    const { db, ctx } = await setup();
    for (const w of ['2026-11-09', '2026-11-16', '2026-11-23'])
      await earnFreeze(db, ctx, w, '2026-12-07');
    expect((await earnFreeze(db, ctx, '2026-11-30', '2026-12-07')).kind).toBe('full');
    expect(await loadFreezeEvents(db)).toHaveLength(3);
  });
});
