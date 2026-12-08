import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays } from '../core';
import { createDb, setCheckin, type GritDb, type HabitInput } from '../db';
import { HabitsStore } from './habits.svelte';

const USER = '0190aaaa-0000-7000-8000-0000000000aa';
const input: HabitInput = {
  name: 'Walk',
  icon: 'flag',
  color: 'clay',
  when_cue: null,
  schedule: { rule: 'daily', times_per_week: null, days: null },
};

let n = 0;
const dbs: GritDb[] = [];
const stores: HabitsStore[] = [];
beforeEach(() => {
  vi.stubGlobal('document', {
    visibilityState: 'visible',
    addEventListener() {},
    removeEventListener() {},
  });
});
afterEach(async () => {
  for (const s of stores.splice(0)) s.close();
  for (const d of dbs.splice(0)) {
    d.close();
    await d.delete();
  }
  vi.unstubAllGlobals();
});

async function open() {
  const db = createDb(`store-${n++}`);
  dbs.push(db);
  const store = new HabitsStore();
  stores.push(store);
  const stop = await store.open(db, USER);
  return { db, store, stop };
}

async function withHabit() {
  const ctx = await open();
  await ctx.store.create(input);
  return { ...ctx, id: ctx.store.habits[0]!.id, today: ctx.store.today };
}

describe('check-in writes', () => {
  it('keeps saving after one write fails, and the box goes back to what is stored', async () => {
    const { db, store, id, today } = await withHabit();
    let fail = true;
    db.checkin.hook('creating', () => {
      if (fail) {
        fail = false;
        throw new Error('disk full');
      }
    });

    const failed = store.toggle(id, today);
    expect(store.stateOf(id, today)).toBe('done');
    expect(await failed).toEqual({ ok: false, kind: 'other' });
    expect(store.stateOf(id, today)).toBe('not_done');
    expect(await db.checkin.count()).toBe(0);

    expect(await store.toggle(id, today)).toEqual({ ok: true });
    expect(store.stateOf(id, today)).toBe('done');
    expect(await db.checkin.count()).toBe(1);
  });

  it('names storage full apart from any other failure', async () => {
    const { db, store, id, today } = await withHabit();
    db.checkin.hook('creating', () => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    expect(await store.toggle(id, today)).toEqual({ ok: false, kind: 'full' });
  });

  it('reports a failure when the write and the read after it both fail', async () => {
    const { db, store, id, today } = await withHabit();
    expect(await store.toggle(id, today)).toEqual({ ok: true });
    db.checkin.hook('creating', () => {
      throw new Error('closed');
    });
    db.checkin.hook('reading', () => {
      throw new Error('closed');
    });
    expect(await store.toggle(id, today)).toEqual({ ok: false, kind: 'other' });
  });

  it('shows what another tab wrote when its own write was skipped', async () => {
    const { db, store, id, today } = await withHabit();
    await setCheckin(db, store['ctx']!, id, today, true, today);
    expect(store.stateOf(id, today)).toBe('not_done');

    store.toggle(id, today);
    await store.idle();
    expect(store.stateOf(id, today)).toBe('done');
    expect(await db.checkin.count()).toBe(1);
  });

  it('ignores days outside today and the 6 days before it', async () => {
    const { db, store, id, today } = await withHabit();
    store.toggle(id, addDays(today, -7));
    store.toggle(id, addDays(today, 1));
    await store.idle();
    expect(await db.checkin.count()).toBe(0);
    store.toggle(id, addDays(today, -6));
    await store.idle();
    expect(await db.checkin.count()).toBe(1);
  });

  it('puts a view that can no longer log its day back on today', async () => {
    const { store, today } = await withHabit();
    store.selected = addDays(today, -6);
    vi.useFakeTimers();
    vi.setSystemTime(new Date(new Date().getTime() + 86_400_000));
    store.rollOver();
    vi.useRealTimers();
    expect(store.today).toBe(addDays(today, 1));
    expect(store.selected).toBe(addDays(today, 1));
  });

  it('drops a queued write when the store closes or moves to another account', async () => {
    const first = await withHabit();
    first.store.toggle(first.id, first.today);
    first.store.close();
    await first.store.idle();
    expect(await first.db.checkin.count()).toBe(0);
  });

  it('is not overwritten by a reload that began before the write finished', async () => {
    const { store, id, today } = await withHabit();
    const reloading = store.reload();
    store.toggle(id, today);
    await reloading;
    await store.idle();
    await store.reload();
    expect(store.stateOf(id, today)).toBe('done');
    expect(store.checkins).toHaveLength(1);
  });
});

describe('habit writes', () => {
  it('recovers after a save that is refused, so the editor can save again', async () => {
    const { store } = await withHabit();
    await expect(
      store.create({ ...input, schedule: { rule: 'set_days', times_per_week: null, days: [] } }),
    ).rejects.toThrow(RangeError);
    await expect(store.create({ ...input, name: 'Read' })).resolves.toBeUndefined();
    expect(store.habits.map((h) => h.name)).toEqual(['Walk', 'Read']);
    const id = store.habits[0]!.id;
    await expect(store.update(id, { ...input, name: 'x'.repeat(201) })).rejects.toThrow(RangeError);
    await store.update(id, { ...input, name: 'Walk far' });
    expect(store.habit(id)?.name).toBe('Walk far');
  });

  it('archives and brings a habit back', async () => {
    const { store, id } = await withHabit();
    expect((await store.setArchived(id, true))?.archived).toBe(true);
    expect(store.habit(id)?.archived).toBe(true);
    expect((await store.setArchived(id, false))?.archived).toBe(false);
    expect(await store.setArchived('missing', true)).toBeNull();
  });
});

describe('a write asked for while the store is still opening', () => {
  it('waits for the open, in order, then runs', async () => {
    const db = createDb(`store-${n++}`);
    dbs.push(db);
    const store = new HabitsStore();
    stores.push(store);
    const order: number[] = [];
    const opening = store.open(db, USER);
    const a = store.enqueue(async () => void order.push(1));
    const b = store.enqueue(async () => void order.push(2));
    await opening;
    await Promise.all([a, b]);
    expect(order).toEqual([1, 2]);
  });

  it('fails when the store closes first, and never counts as saved', async () => {
    const db = createDb(`store-${n++}`);
    dbs.push(db);
    const store = new HabitsStore();
    stores.push(store);
    let ran = false;
    const opening = store.open(db, USER);
    const quiet = store.enqueue(async () => void (ran = true));
    const loud = store.enqueue(async () => void (ran = true), true);
    const rejected = expect(loud).rejects.toThrow();
    store.close();
    await opening;
    expect(await quiet).toBeUndefined();
    await rejected;
    expect(ran).toBe(false);
  });

  it('fails on a store that was never opened', async () => {
    const store = new HabitsStore();
    expect(await store.enqueue(async () => 1)).toBeUndefined();
    await expect(store.enqueue(async () => 1, true)).rejects.toThrow();
  });
});
