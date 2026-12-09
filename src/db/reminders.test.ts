import 'fake-indexeddb/auto';
import { createHabit, updateHabit } from './habit-write';
import { afterEach, describe, expect, it } from 'vitest';
import { createDb, loadRecordContext, type HabitInput } from '.';
import {
  SERVER_DEVICE,
  liveSubscriptions,
  readDeviceFlag,
  readSunday,
  removeSubscription,
  restoreSubscription,
  saveSubscription,
  setHabitReminder,
  subscriptionsOfEndpoint,
  touchSubscription,
  writeDeviceFlag,
} from './reminders';
import { updateSettings } from './game-settings';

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
  const db = createDb(`reminders-${n++}`);
  dbs.push(db);
  return { db, ctx: await loadRecordContext(db, USER) };
}
const input: HabitInput = {
  name: 'Workout',
  icon: 'flag',
  color: 'clay',
  when_cue: 'After work',
  schedule: { rule: 'daily', times_per_week: null, days: null },
};
const sub = {
  endpoint: 'https://push.example.test/1',
  p256dh: 'k',
  auth: 'a',
  label: 'Phone · Chrome',
  timezone: 'Africa/Accra',
  today: '2026-12-09',
};

describe('habit reminders', () => {
  it('start off with no time, and a habit saved with a reminder keeps it', async () => {
    const { db, ctx } = await setup();
    const a = await createHabit(db, ctx, input, '2026-12-09');
    expect(a.habit).toMatchObject({ reminder_enabled: false, reminder_time: null });
    const b = await createHabit(
      db,
      ctx,
      { ...input, reminder: { enabled: true, time: '18:00' } },
      '2026-12-09',
    );
    expect(b.habit).toMatchObject({ reminder_enabled: true, reminder_time: '18:00' });
  });
  it('an edit without a reminder leaves it, and one with it changes only those fields', async () => {
    const { db, ctx } = await setup();
    const { habit } = await createHabit(
      db,
      ctx,
      { ...input, reminder: { enabled: true, time: '18:00' } },
      '2026-12-09',
    );
    await updateHabit(db, ctx, habit.id, { ...input, name: 'Run' }, '2026-12-09');
    expect(await db.habit.get(habit.id)).toMatchObject({
      name: 'Run',
      reminder_enabled: true,
      reminder_time: '18:00',
    });
    await updateHabit(
      db,
      ctx,
      habit.id,
      { ...input, name: 'Run', reminder: { enabled: false, time: '18:00' } },
      '2026-12-09',
    );
    const row = await db.habit.get(habit.id);
    expect(row).toMatchObject({ reminder_enabled: false, reminder_time: '18:00' });
    expect(row!.field_hlc.reminder_enabled! > row!.field_hlc.reminder_time!).toBe(true);
  });
  it('setHabitReminder stamps only what it changes and queues it', async () => {
    const { db, ctx } = await setup();
    const { habit } = await createHabit(db, ctx, input, '2026-12-09');
    const before = await db.outbox.count();
    const res = await setHabitReminder(db, ctx, habit.id, {
      reminder_enabled: true,
      reminder_time: '09:00',
    });
    expect(res).toMatchObject({ reminder_enabled: true, reminder_time: '09:00' });
    expect(await db.outbox.count()).toBe(before + 1);
    expect(await setHabitReminder(db, ctx, 'missing', { reminder_enabled: true })).toBeNull();
  });
});

describe('this device', () => {
  it('remembers on and off', async () => {
    const { db } = await setup();
    expect(await readDeviceFlag(db)).toBeNull();
    await writeDeviceFlag(db, 'on');
    expect(await readDeviceFlag(db)).toBe('on');
    await writeDeviceFlag(db, 'off');
    expect(await readDeviceFlag(db)).toBe('off');
  });
  it('saves a subscription with its zone and last-seen day, and finds it by endpoint', async () => {
    const { db, ctx } = await setup();
    const row = await saveSubscription(db, ctx, sub);
    expect(row).toMatchObject({
      timezone: 'Africa/Accra',
      last_seen_on: '2026-12-09',
      label: 'Phone · Chrome',
    });
    expect(await subscriptionsOfEndpoint(db, sub.endpoint)).toHaveLength(1);
    await touchSubscription(db, ctx, row.id, {
      timezone: 'Asia/Tokyo',
      label: row.label!,
      last_seen_on: '2026-12-10',
    });
    expect(await db.push_subscription.get(row.id)).toMatchObject({
      timezone: 'Asia/Tokyo',
      last_seen_on: '2026-12-10',
    });
  });
  it('removes a subscription with a tombstone and Undo brings it back', async () => {
    const { db, ctx } = await setup();
    const row = await saveSubscription(db, ctx, sub);
    expect(await removeSubscription(db, ctx, row.id)).toMatchObject({ device_id: ctx.deviceId });
    expect(await liveSubscriptions(db)).toEqual([]);
    expect(await removeSubscription(db, ctx, row.id)).toBeNull();
    await restoreSubscription(db, ctx, row.id);
    expect(await liveSubscriptions(db)).toHaveLength(1);
    expect(SERVER_DEVICE).toBe('00000000-0000-0000-0000-000000000000');
  });
  it('reads the Sunday review settings, 19:00 and off until set', async () => {
    const { db, ctx } = await setup();
    expect(await readSunday(db, USER)).toEqual({ on: false, time: '19:00' });
    await updateSettings(db, ctx, { sunday_nudge: true, sunday_nudge_time: '08:30' });
    expect(await readSunday(db, USER)).toEqual({ on: true, time: '08:30' });
  });
});
