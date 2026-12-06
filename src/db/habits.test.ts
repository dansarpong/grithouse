import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { dayState, isDue, scheduleInForce, weeklyProgress } from '../core';
import {
  createDb,
  createHabit,
  deleteHabit,
  loadHabitData,
  loadRecordContext,
  setArchived,
  setCheckin,
  updateHabit,
  type HabitInput,
} from '.';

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
  const db = createDb(`habits-${n++}`);
  dbs.push(db);
  return { db, ctx: await loadRecordContext(db, USER) };
}

const daily: HabitInput = {
  name: 'Workout',
  icon: 'flag',
  color: 'clay',
  when_cue: 'After work, 6 pm',
  schedule: { rule: 'daily', times_per_week: null, days: null },
};

describe('habits', () => {
  it('creates a habit with its first schedule and queues both', async () => {
    const { db, ctx } = await setup();
    const { habit, schedule } = await createHabit(db, ctx, daily, '2026-12-06');
    expect(habit.kind).toBe('yes_no');
    expect(schedule).toMatchObject({
      habit_id: habit.id,
      effective_from: '2026-12-06',
      rule: 'daily',
    });
    expect(await db.outbox.count()).toBe(2);
  });

  it('appends a schedule version effective today when the schedule changes, and keeps the old one', async () => {
    const { db, ctx } = await setup();
    const { habit } = await createHabit(db, ctx, daily, '2026-12-01');
    const edit: HabitInput = {
      ...daily,
      schedule: { rule: 'times_per_week', times_per_week: 3, days: null },
    };
    const res = await updateHabit(db, ctx, habit.id, edit, '2026-12-04');
    expect(res?.schedule?.effective_from).toBe('2026-12-04');
    const versions = await db.habit_schedule.where('habit_id').equals(habit.id).toArray();
    expect(versions).toHaveLength(2);
    expect(scheduleInForce(versions, '2026-12-03')?.rule).toBe('daily');
    expect(scheduleInForce(versions, '2026-12-04')?.rule).toBe('times_per_week');
    expect(isDue(versions, '2026-12-03')).toBe(true);
  });

  it('adds no version when only the name, colour or cue change', async () => {
    const { db, ctx } = await setup();
    const { habit } = await createHabit(db, ctx, daily, '2026-12-01');
    const res = await updateHabit(
      db,
      ctx,
      habit.id,
      { ...daily, name: 'Run', color: 'teal', when_cue: null },
      '2026-12-04',
    );
    expect(res?.schedule).toBeNull();
    expect(res?.habit).toMatchObject({ name: 'Run', color: 'teal', when_cue: null });
    expect(res?.habit.field_hlc.name).not.toBe(res?.habit.field_hlc.icon);
    expect(await db.habit_schedule.count()).toBe(1);
  });

  it('keeps set days sorted and ignores them for other rules', async () => {
    const { db, ctx } = await setup();
    const { schedule } = await createHabit(
      db,
      ctx,
      { ...daily, schedule: { rule: 'set_days', times_per_week: 5, days: [5, 1, 3] } },
      '2026-12-01',
    );
    expect(schedule.days).toEqual([1, 3, 5]);
    expect(schedule.times_per_week).toBeNull();
  });

  it('archives and restores, and deletes with a tombstone that hides its check-ins', async () => {
    const { db, ctx } = await setup();
    const { habit } = await createHabit(db, ctx, daily, '2026-12-01');
    await setCheckin(db, ctx, habit.id, '2026-12-03', true);
    expect((await setArchived(db, ctx, habit.id, true))?.archived).toBe(true);
    expect((await setArchived(db, ctx, habit.id, false))?.archived).toBe(false);
    const gone = await deleteHabit(db, ctx, habit.id);
    expect(gone?.deleted_at).toBeTruthy();
    expect(await db.habit.get(habit.id)).toBeDefined();
    const data = await loadHabitData(db, USER, '2026-12-06');
    expect(data.habits).toEqual([]);
    expect(data.schedules).toEqual([]);
    expect(data.checkins).toEqual([]);
    expect(await db.checkin.count()).toBe(1);
    expect((await db.outbox.toArray()).at(-1)).toMatchObject({
      op: 'delete',
      fields: ['deleted_at'],
    });
  });
});

describe('check-ins', () => {
  it('appends events and the latest one wins per day', async () => {
    const { db, ctx } = await setup();
    const { habit, schedule } = await createHabit(db, ctx, daily, '2026-12-01');
    const day = '2026-12-05';
    await setCheckin(db, ctx, habit.id, day, true);
    await setCheckin(db, ctx, habit.id, day, false);
    await setCheckin(db, ctx, habit.id, day, true);
    const events = await db.checkin.toArray();
    expect(events.map((e) => e.action)).toEqual(['add', 'remove', 'add']);
    expect(dayState(events, habit.id, day)).toBe('done');
    expect(weeklyProgress([schedule], events, habit.id, day).done).toBe(1);
  });

  it('writes nothing when the day is already in that state', async () => {
    const { db, ctx } = await setup();
    const { habit } = await createHabit(db, ctx, daily, '2026-12-01');
    expect(await setCheckin(db, ctx, habit.id, '2026-12-05', false)).toBeNull();
    await setCheckin(db, ctx, habit.id, '2026-12-05', true);
    expect(await setCheckin(db, ctx, habit.id, '2026-12-05', true)).toBeNull();
    expect(await db.checkin.count()).toBe(1);
  });

  it('stores the local date it was made for and one outbox entry per event', async () => {
    const { db, ctx } = await setup();
    const { habit } = await createHabit(db, ctx, daily, '2026-12-01');
    const before = await db.outbox.count();
    const c = await setCheckin(db, ctx, habit.id, '2026-12-02', true);
    expect(c).toMatchObject({ local_date: '2026-12-02', value: 1, action: 'add' });
    expect(await db.outbox.count()).toBe(before + 1);
  });

  it('loads only recent check-ins and reads the week start from settings', async () => {
    const { db, ctx } = await setup();
    const { habit } = await createHabit(db, ctx, daily, '2026-10-01');
    await setCheckin(db, ctx, habit.id, '2026-10-02', true);
    await setCheckin(db, ctx, habit.id, '2026-12-05', true);
    expect((await loadHabitData(db, USER, '2026-12-06')).checkins).toHaveLength(1);
    expect((await loadHabitData(db, USER, '2026-12-06')).weekStart).toBe(1);
  });
});
