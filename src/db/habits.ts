import {
  addDays,
  canLogOn,
  createAppendOnly,
  dayState,
  HlcDriftError,
  maxHlc,
  setDeleted,
  settingsId,
  updateRecord,
  type Checkin,
  type Habit,
  type HabitSchedule,
  type WeekRule,
  type LocalDate,
  type RecordContext,
  type ScheduleInput,
} from '../core';
import { weekRuleOf } from '../core/prefs';
import type { IsoWeekday } from '../core/types';
import type { GritDb } from './schema';
import { appendRecord, writeRecord } from './write';

export interface HabitInput {
  name: string;
  icon: string;
  color: string;
  when_cue: string | null;
  /** The reminder switch and time; absent on callers that don't edit it (kept as stored). */
  reminder?: { enabled: boolean; time: string | null };
  /** The area (M10); absent on callers that don't edit it (kept as stored), null for no area. */
  area_id?: string | null;
  schedule: ScheduleInput;
  /**
   * An amount habit's target per day (a whole number, 1 to 1,000,000) and unit as typed (M11). Absent
   * on callers that don't edit them (kept as stored); null for a done-or-not habit.
   */
  amount?: { target: number; unit: string } | null;
}

export interface HabitData {
  habits: Habit[];
  schedules: HabitSchedule[];
  checkins: Checkin[];
  weekStart: WeekRule;
  /** The settings row's `week_start` column: the base the dated list in prefs overrides. */
  weekColumn: IsoWeekday;
}

/** Check-ins older than this are not read for Today: the strip and its weeks fit well inside. */
const LOAD_DAYS_BACK = 14;

export async function loadHabitData(
  db: GritDb,
  userId: string,
  today: LocalDate,
): Promise<HabitData> {
  const [habits, schedules, checkins, settings] = await db.transaction(
    'r',
    [db.habit, db.habit_schedule, db.checkin, db.user_settings],
    () =>
      Promise.all([
        db.habit.filter((h) => !h.deleted_at).toArray(),
        db.habit_schedule.filter((s) => !s.deleted_at).toArray(),
        db.checkin
          .where('local_date')
          .aboveOrEqual(addDays(today, -LOAD_DAYS_BACK))
          .filter((c) => !c.deleted_at)
          .toArray(),
        db.user_settings.get(settingsId(userId)),
      ]),
  );
  const live = new Set(habits.map((h) => h.id));
  return {
    habits: habits.sort((a, b) => a.sort_order - b.sort_order || (a.id < b.id ? -1 : 1)),
    schedules: schedules.filter((s) => live.has(s.habit_id)),
    checkins: checkins.filter((c) => live.has(c.habit_id)),
    weekStart:
      settings && !settings.deleted_at ? weekRuleOf(settings.week_start, settings.prefs) : 1,
    weekColumn: settings && !settings.deleted_at ? settings.week_start : 1,
  };
}

/** The most characters a name or cue holds: the database's `char_length` counts code points. */
/** The stored, live events of one habit on one day: what the box should show. */
export async function loadDayCheckins(
  db: GritDb,
  habitId: string,
  date: LocalDate,
): Promise<Checkin[]> {
  const events = await db.checkin.where('[habit_id+local_date]').equals([habitId, date]).toArray();
  return events.filter((c) => !c.deleted_at);
}

export const HABIT_TABLES = (db: GritDb) => [db.habit, db.habit_schedule, db.outbox, db.meta];

export async function setArchived(
  db: GritDb,
  ctx: RecordContext,
  habitId: string,
  archived: boolean,
): Promise<Habit | null> {
  return db.transaction('rw', HABIT_TABLES(db), async () => {
    const current = await db.habit.get(habitId);
    if (!current || current.deleted_at) return null;
    return writeRecord(db, ctx, 'habit', () => updateRecord(ctx, current, { archived }));
  });
}

/** Tombstone a habit: its check-ins and schedule versions stay and are hidden with it. */
export async function deleteHabit(
  db: GritDb,
  ctx: RecordContext,
  habitId: string,
): Promise<Habit | null> {
  return db.transaction('rw', HABIT_TABLES(db), async () => {
    const current = await db.habit.get(habitId);
    if (!current || current.deleted_at) return null;
    return writeRecord(
      db,
      ctx,
      'habit',
      () => ({
        record: setDeleted(ctx, current, new Date().toISOString()),
        fields: ['deleted_at'],
      }),
      'delete',
    );
  });
}

/** Bring a deleted habit back, with the check-ins and schedule versions that were hidden with it. */
export async function restoreHabit(
  db: GritDb,
  ctx: RecordContext,
  habitId: string,
): Promise<Habit | null> {
  return db.transaction('rw', [...HABIT_TABLES(db), db.checkin], async () => {
    const current = await db.habit.get(habitId);
    if (!current || !current.deleted_at) return null;
    const restored = await writeRecord(db, ctx, 'habit', () => ({
      record: setDeleted(ctx, current, null),
      fields: ['deleted_at'],
    }));
    // Always send the children again. What matters is when this push reaches the server, not when the
    // restore was made: if the server's purge ran meanwhile, the habit arrives as an INSERT (no restore
    // trigger) and its children are gone. Where it still has them, the insert is ignored, and its
    // restore trigger makes them pullable instead.
    const children = [
      ...(await db.habit_schedule.where('habit_id').equals(habitId).toArray()),
      ...(await db.checkin
        .where('[habit_id+local_date]')
        .between([habitId, ''], [habitId, '\uffff'])
        .toArray()),
    ];
    const table = (c: (typeof children)[number]) => ('rule' in c ? 'habit_schedule' : 'checkin');
    const at = new Date().toISOString();
    await db.outbox.bulkAdd(
      children.map((c) => ({
        table: table(c) as 'habit_schedule' | 'checkin',
        record_id: c.id,
        op: 'put' as const,
        fields: ['*'],
        hlc: c.updated_hlc,
        created_at: at,
        attempts: 0,
        last_error: null,
      })),
    );
    return restored;
  });
}

/** Deleted habits still inside their 30 days, most recently deleted first. */
export async function loadDeletedHabits(db: GritDb): Promise<Habit[]> {
  const gone = await db.habit.where('deleted_at').above('').toArray();
  return gone.sort((a, b) => (a.deleted_at! < b.deleted_at! ? 1 : -1));
}

/**
 * Add or remove a yes/no check-in for a day. A new event is appended only when it changes the
 * day's state, so a double tap or a replay never piles up events. Returns null when nothing
 * was written. Only today and the 6 days before it can be logged (`canLogOn`).
 */
export async function setCheckin(
  db: GritDb,
  ctx: RecordContext,
  habitId: string,
  date: LocalDate,
  done: boolean,
  today: LocalDate,
): Promise<Checkin | null> {
  if (!canLogOn(date, today)) throw new RangeError(`${date} can't be logged on ${today}`);
  return db.transaction('rw', db.checkin, db.outbox, db.meta, async () => {
    const existing = await db.checkin
      .where('[habit_id+local_date]')
      .equals([habitId, date])
      .toArray();
    if ((dayState(existing, habitId, date) === 'done') === done) return null;
    return appendRecord(db, ctx, 'checkin', () => {
      // An event another device made may carry a later stamp than this clock has seen; this
      // one must sort after it, or the tap would not change the day.
      const latest = existing.reduce<string | null>(
        (top, e) => (top === null ? e.created_hlc : maxHlc(top, e.created_hlc)),
        null,
      );
      if (latest) {
        try {
          ctx.clock.receive(latest);
        } catch (e) {
          if (!(e instanceof HlcDriftError)) throw e;
        }
      }
      return createAppendOnly<Checkin>(ctx, {
        habit_id: habitId,
        local_date: date,
        value: 1,
        action: done ? 'add' : 'remove',
      });
    });
  });
}
