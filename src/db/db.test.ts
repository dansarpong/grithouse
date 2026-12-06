import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { createAppendOnly, createRecord, TABLE_NAMES, type Checkin, type Habit } from '../core';
import { createDb, dbNameFor, loadRecordContext, pendingCount, putWithOutbox, SCHEMA_V1 } from '.';

const USER = '0190aaaa-0000-7000-8000-0000000000aa';
let n = 0;
const open = () => createDb(`test-${n++}`);
const dbs: ReturnType<typeof createDb>[] = [];
afterEach(async () => {
  for (const d of dbs.splice(0)) {
    d.close();
    await d.delete();
  }
});

describe('local schema', () => {
  it('has a table for every entity, plus outbox and meta', async () => {
    const db = open();
    dbs.push(db);
    await db.open();
    const names = db.tables.map((t) => t.name).sort();
    expect(names).toEqual([...TABLE_NAMES, 'outbox', 'meta'].sort());
    expect(Object.keys(SCHEMA_V1).sort()).toEqual(names);
  });

  it('names databases per account', () => {
    expect(dbNameFor(USER)).toBe(`grithouse-${USER}`);
  });

  it('creates a stable device id and persists the clock', async () => {
    const db = open();
    dbs.push(db);
    const a = await loadRecordContext(db, USER);
    const b = await loadRecordContext(db, USER);
    expect(b.deviceId).toBe(a.deviceId);
  });

  it('writes a record and an outbox entry together', async () => {
    const db = open();
    dbs.push(db);
    const ctx = await loadRecordContext(db, USER);
    const habit = createRecord<Habit>(ctx, {
      name: 'Workout',
      icon: 'dumbbell',
      color: 'clay',
      kind: 'yes_no',
      unit: null,
      archived: false,
      when_cue: null,
      area_id: null,
      sort_order: 0,
    });
    await putWithOutbox(db, ctx, 'habit', habit, Object.keys(habit.field_hlc));
    expect((await db.habit.get(habit.id))?.name).toBe('Workout');
    const [entry] = await db.outbox.toArray();
    expect(entry).toMatchObject({ table: 'habit', record_id: habit.id, op: 'put', attempts: 0 });
    expect(await pendingCount(db)).toBe(1);
    const resumed = await loadRecordContext(db, USER);
    expect(resumed.clock.now() > habit.updated_hlc).toBe(true);
  });

  it('queries check-ins by habit and date, and tombstones by index', async () => {
    const db = open();
    dbs.push(db);
    const ctx = await loadRecordContext(db, USER);
    const mk = (date: string) =>
      createAppendOnly<Checkin>(ctx, { habit_id: 'h1', local_date: date, value: 1, action: 'add' });
    const one = mk('2026-12-05');
    await db.checkin.bulkPut([one, mk('2026-12-06')]);
    const hits = await db.checkin
      .where('[habit_id+local_date]')
      .equals(['h1', '2026-12-05'])
      .toArray();
    expect(hits.map((c) => c.id)).toEqual([one.id]);
    await db.checkin.put({ ...one, deleted_at: '2026-12-06T00:00:00.000Z' });
    expect(await db.checkin.where('deleted_at').above('').count()).toBe(1);
  });
});
