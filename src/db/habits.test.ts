import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import {
  dayState,
  formatHlc,
  isDue,
  scheduleInForce,
  weeklyProgress,
  type IsoWeekday,
} from '../core';
import { createSettings } from '../core/settings';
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

const TODAY = '2026-12-06';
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
    await setCheckin(db, ctx, habit.id, '2026-12-03', true, TODAY);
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
    await setCheckin(db, ctx, habit.id, day, true, TODAY);
    await setCheckin(db, ctx, habit.id, day, false, TODAY);
    await setCheckin(db, ctx, habit.id, day, true, TODAY);
    const events = await db.checkin.toArray();
    expect(events.map((e) => e.action)).toEqual(['add', 'remove', 'add']);
    expect(dayState(events, habit.id, day)).toBe('done');
    expect(weeklyProgress([schedule], events, habit.id, day).done).toBe(1);
  });

  it('writes nothing when the day is already in that state', async () => {
    const { db, ctx } = await setup();
    const { habit } = await createHabit(db, ctx, daily, '2026-12-01');
    expect(await setCheckin(db, ctx, habit.id, '2026-12-05', false, TODAY)).toBeNull();
    await setCheckin(db, ctx, habit.id, '2026-12-05', true, TODAY);
    expect(await setCheckin(db, ctx, habit.id, '2026-12-05', true, TODAY)).toBeNull();
    expect(await db.checkin.count()).toBe(1);
  });

  it('stores the local date it was made for and one outbox entry per event', async () => {
    const { db, ctx } = await setup();
    const { habit } = await createHabit(db, ctx, daily, '2026-12-01');
    const before = await db.outbox.count();
    const c = await setCheckin(db, ctx, habit.id, '2026-12-02', true, TODAY);
    expect(c).toMatchObject({ local_date: '2026-12-02', value: 1, action: 'add' });
    expect(await db.outbox.count()).toBe(before + 1);
  });

  it('loads only recent check-ins and reads the week start from settings', async () => {
    const { db, ctx } = await setup();
    const { habit } = await createHabit(db, ctx, daily, '2026-10-01');
    await setCheckin(db, ctx, habit.id, '2026-10-02', true, '2026-10-02');
    await setCheckin(db, ctx, habit.id, '2026-12-05', true, TODAY);
    const before = await loadHabitData(db, USER, TODAY);
    expect(before.checkins).toHaveLength(1);
    expect(before.weekStart).toBe(1);
    await db.user_settings.put({ ...createSettings(USER, ctx.deviceId), week_start: 7 });
    expect((await loadHabitData(db, USER, TODAY)).weekStart).toBe(7);
  });

  it('refuses days outside today and the 6 days before it', async () => {
    const { db, ctx } = await setup();
    const { habit } = await createHabit(db, ctx, daily, '2026-11-01');
    await expect(setCheckin(db, ctx, habit.id, '2026-11-30', true, TODAY)).resolves.toMatchObject({
      local_date: '2026-11-30',
    });
    await expect(setCheckin(db, ctx, habit.id, '2026-11-29', true, TODAY)).rejects.toThrow(
      RangeError,
    );
    await expect(setCheckin(db, ctx, habit.id, '2026-12-07', true, TODAY)).rejects.toThrow(
      RangeError,
    );
    expect(await db.checkin.count()).toBe(1);
  });

  it('lets a tap win over a later stamp from another device', async () => {
    const { db, ctx } = await setup();
    const { habit } = await createHabit(db, ctx, daily, '2026-12-01');
    const day = '2026-12-05';
    const ahead = formatHlc({ physical: Date.now() + 60 * 60 * 1000, counter: 0, node: 'remote' });
    await db.checkin.add({
      id: 'remote-event',
      user_id: USER,
      habit_id: habit.id,
      local_date: day,
      value: 1,
      action: 'add',
      created_hlc: ahead,
      updated_hlc: ahead,
      device_id: 'remote',
      deleted_at: null,
    });
    expect(await setCheckin(db, ctx, habit.id, day, true, TODAY)).toBeNull();
    const removed = await setCheckin(db, ctx, habit.id, day, false, TODAY);
    expect(removed!.created_hlc > ahead).toBe(true);
    expect(dayState(await db.checkin.toArray(), habit.id, day)).toBe('not_done');
  });
});

describe('input checks', () => {
  it('mirrors the database checks on the schedule', async () => {
    const { db, ctx } = await setup();
    const make = (schedule: HabitInput['schedule']) =>
      createHabit(db, ctx, { ...daily, schedule }, TODAY);
    await expect(make({ rule: 'set_days', times_per_week: null, days: [] })).rejects.toThrow(
      RangeError,
    );
    await expect(make({ rule: 'set_days', times_per_week: null, days: null })).rejects.toThrow(
      RangeError,
    );
    await expect(
      make({ rule: 'set_days', times_per_week: null, days: [8 as IsoWeekday] }),
    ).rejects.toThrow(RangeError);
    await expect(make({ rule: 'times_per_week', times_per_week: 0, days: null })).rejects.toThrow(
      RangeError,
    );
    await expect(make({ rule: 'times_per_week', times_per_week: 8, days: null })).rejects.toThrow(
      RangeError,
    );
    await expect(
      make({ rule: 'times_per_week', times_per_week: null, days: null }),
    ).rejects.toThrow(RangeError);
    expect(await db.habit.count()).toBe(0);
    await expect(
      make({ rule: 'times_per_week', times_per_week: 7, days: null }),
    ).resolves.toBeTruthy();
  });

  it('holds a name and a cue to 200 code points on create and update', async () => {
    const { db, ctx } = await setup();
    const emoji = '\u{1F600}';
    const ok = emoji.repeat(200);
    const { habit } = await createHabit(db, ctx, { ...daily, name: ok, when_cue: ok }, TODAY);
    await expect(createHabit(db, ctx, { ...daily, name: ok + 'a' }, TODAY)).rejects.toThrow(
      RangeError,
    );
    await expect(
      updateHabit(db, ctx, habit.id, { ...daily, when_cue: ok + 'a' }, TODAY),
    ).rejects.toThrow(RangeError);
    await expect(
      updateHabit(db, ctx, habit.id, { ...daily, name: ok }, TODAY),
    ).resolves.toBeTruthy();
    expect(await db.habit.count()).toBe(1);
  });
});
