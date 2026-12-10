import {
  createRecord,
  setDeleted,
  settingsId,
  updateRecord,
  type Habit,
  type LocalDate,
  type PushSubscription,
  type RecordContext,
} from '../core';
import type { GritDb } from './schema';
import { writeRecord } from './write';

/** Whether this device wants reminders: `on` after it asked for them, `off` after it was turned off or removed. */
const DEVICE_KEY = 'reminders_device';
export type DeviceFlag = 'on' | 'off';

/** The id the server writes as `device_id` on a subscription it dropped itself (`drop_subscription`). */
export const SERVER_DEVICE = '00000000-0000-0000-0000-000000000000';

export async function readDeviceFlag(db: GritDb): Promise<DeviceFlag | null> {
  const v = (await db.meta.get(DEVICE_KEY))?.value;
  return v === 'on' || v === 'off' ? v : null;
}

export async function writeDeviceFlag(db: GritDb, flag: DeviceFlag): Promise<void> {
  await db.meta.put({ key: DEVICE_KEY, value: flag });
}

/** The message of the database's 10-device limit, as the engine stored it when it set a subscription aside. */
export const CAP_MESSAGE = 'too many push subscriptions';

/** The subscription rows the server refused for the 10-device limit and the engine set aside. */
export async function cappedSubscriptionIds(db: GritDb): Promise<Set<string>> {
  const rows = await db.quarantine
    .where('[table+record_id]')
    .between(['push_subscription', ''], ['push_subscription', '\uffff'])
    .toArray();
  return new Set(rows.filter((q) => q.message.includes(CAP_MESSAGE)).map((q) => q.record_id));
}

/** Puts the set-aside subscription rows back in the outbox: a device was removed, so there may be room now. */
export async function requeueCapped(db: GritDb): Promise<number> {
  return db.transaction('rw', db.push_subscription, db.outbox, db.quarantine, async () => {
    let queued = 0;
    const ids = await cappedSubscriptionIds(db);
    for (const q of await db.quarantine
      .where('[table+record_id]')
      .between(['push_subscription', ''], ['push_subscription', '\uffff'])
      .toArray()) {
      if (!ids.has(q.record_id)) continue;
      await db.quarantine.delete(q.seq!);
      const row = await db.push_subscription.get(q.record_id);
      if (!row) continue;
      await db.outbox.add({
        table: 'push_subscription',
        record_id: q.record_id,
        op: 'put',
        fields: ['*'],
        hlc: row.updated_hlc,
        created_at: new Date().toISOString(),
        attempts: 0,
        last_error: null,
      });
      queued++;
    }
    return queued;
  });
}

/** The account's live push subscriptions, one per device that allowed notifications. */
export async function liveSubscriptions(db: GritDb): Promise<PushSubscription[]> {
  return (await db.push_subscription.toArray()).filter((s) => !s.deleted_at);
}

export async function subscriptionsOfEndpoint(
  db: GritDb,
  endpoint: string,
): Promise<PushSubscription[]> {
  return db.push_subscription.where('endpoint').equals(endpoint).toArray();
}

export interface SubscriptionInput {
  endpoint: string;
  p256dh: string;
  auth: string;
  label: string;
  timezone: string;
  today: LocalDate;
}

/** A new row for this device's browser subscription. */
export async function saveSubscription(
  db: GritDb,
  ctx: RecordContext,
  input: SubscriptionInput,
): Promise<PushSubscription> {
  const { today, ...rest } = input;
  return writeRecord(db, ctx, 'push_subscription', () => {
    const record = createRecord<PushSubscription>(ctx, { ...rest, last_seen_on: today });
    return { record, fields: Object.keys(record.field_hlc) };
  });
}

/** Keeps the row's time zone, label and last-seen day current; a write only when one changed. */
export async function touchSubscription(
  db: GritDb,
  ctx: RecordContext,
  id: string,
  patch: Pick<SubscriptionInput, 'timezone' | 'label'> & { last_seen_on: LocalDate },
): Promise<void> {
  await db.transaction('rw', [db.push_subscription, db.outbox, db.meta], async () => {
    const row = await db.push_subscription.get(id);
    if (!row || row.deleted_at) return;
    await writeRecord(db, ctx, 'push_subscription', () => updateRecord(ctx, row, patch));
  });
}

/** Removes a device's subscription (a tombstone, so it can be taken back with Undo). */
export async function removeSubscription(
  db: GritDb,
  ctx: RecordContext,
  id: string,
): Promise<PushSubscription | null> {
  return db.transaction('rw', [db.push_subscription, db.outbox, db.meta], async () => {
    const row = await db.push_subscription.get(id);
    if (!row || row.deleted_at) return null;
    return writeRecord(
      db,
      ctx,
      'push_subscription',
      () => ({
        record: setDeleted(ctx, row, new Date().toISOString()),
        fields: ['deleted_at'],
      }),
      'delete',
    );
  });
}

export async function restoreSubscription(
  db: GritDb,
  ctx: RecordContext,
  id: string,
): Promise<PushSubscription | null> {
  return db.transaction('rw', [db.push_subscription, db.outbox, db.meta], async () => {
    const row = await db.push_subscription.get(id);
    if (!row || !row.deleted_at) return null;
    return writeRecord(db, ctx, 'push_subscription', () => ({
      record: setDeleted(ctx, row, null),
      fields: ['deleted_at'],
    }));
  });
}

export interface ReminderPatch {
  reminder_enabled?: boolean;
  reminder_time?: string | null;
}

/** A habit's reminder switch and time: per-field edits, merged with the rest of the habit. */
export async function setHabitReminder(
  db: GritDb,
  ctx: RecordContext,
  habitId: string,
  patch: ReminderPatch,
): Promise<Habit | null> {
  return db.transaction('rw', [db.habit, db.outbox, db.meta], async () => {
    const current = await db.habit.get(habitId);
    if (!current || current.deleted_at) return null;
    return writeRecord(db, ctx, 'habit', () => updateRecord(ctx, current, patch));
  });
}

export interface SundaySettings {
  on: boolean;
  time: string;
}

export const DEFAULT_SUNDAY_TIME = '19:00';

export async function readSunday(db: GritDb, userId: string): Promise<SundaySettings> {
  const row = await db.user_settings.get(settingsId(userId));
  return {
    on: !!row && !row.deleted_at && row.sunday_nudge,
    time: row?.sunday_nudge_time ?? DEFAULT_SUNDAY_TIME,
  };
}
