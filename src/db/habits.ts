import {
  addDays,
  canLogOn,
  createAppendOnly,
  createRecord,
  dayState,
  dayTotal,
  HlcDriftError,
  maxHlc,
  sameRule,
  scheduleInForce,
  setDeleted,
  settingsId,
  updateRecord,
  MAX_AMOUNT,
  MAX_UNIT_LENGTH,
  type Checkin,
  type Habit,
  type HabitSchedule,
  type IsoWeekday,
  type LocalDate,
  type RecordContext,
  type ScheduleInput,
} from '../core';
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
  weekStart: IsoWeekday;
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
    weekStart: settings && !settings.deleted_at ? settings.week_start : 1,
  };
}

/** The most characters a name or cue holds: the database's `char_length` counts code points. */
export const MAX_TEXT_LENGTH = 200;

const codePoints = (text: string) => [...text].length;

/** Mirrors the database checks, so a bad write fails here rather than stalling the sync queue. */
function assertValid(input: HabitInput): void {
  if (codePoints(input.name) > MAX_TEXT_LENGTH) throw new RangeError('The name is too long');
  if (input.when_cue !== null && codePoints(input.when_cue) > MAX_TEXT_LENGTH)
    throw new RangeError('The cue is too long');
  if (input.amount) {
    const { target, unit } = input.amount;
    if (!Number.isInteger(target) || target < 1 || target > MAX_AMOUNT)
      throw new RangeError('The target is a whole number from 1 to 1,000,000');
    if (unit.trim() === '') throw new RangeError('An amount habit needs its unit');
    if (codePoints(unit) > MAX_UNIT_LENGTH) throw new RangeError('The unit is too long');
  }
  const { rule, times_per_week: n, days } = input.schedule;
  if (rule === 'set_days') {
    if (!days || days.length === 0) throw new RangeError('Set days needs at least one day');
    if (days.some((d) => !Number.isInteger(d) || d < 1 || d > 7))
      throw new RangeError('Days run from 1 to 7');
  }
  if (rule === 'times_per_week' && (!Number.isInteger(n) || n! < 1 || n! > 7))
    throw new RangeError('Times a week runs from 1 to 7');
}

/** The stored, live events of one habit on one day: what the box should show. */
export async function loadDayCheckins(
  db: GritDb,
  habitId: string,
  date: LocalDate,
): Promise<Checkin[]> {
  const events = await db.checkin.where('[habit_id+local_date]').equals([habitId, date]).toArray();
  return events.filter((c) => !c.deleted_at);
}

const scheduleBody = (
  habitId: string,
  today: LocalDate,
  s: ScheduleInput,
  target: number | null,
) => ({
  habit_id: habitId,
  effective_from: today,
  rule: s.rule,
  times_per_week: s.rule === 'times_per_week' ? s.times_per_week : null,
  days: s.rule === 'set_days' ? [...(s.days ?? [])].sort() : null,
  quantity_target: target,
});

const HABIT_TABLES = (db: GritDb) => [db.habit, db.habit_schedule, db.outbox, db.meta];

/** A new habit and its first schedule version (effective from today), saved together. */
export async function createHabit(
  db: GritDb,
  ctx: RecordContext,
  input: HabitInput,
  today: LocalDate,
): Promise<{ habit: Habit; schedule: HabitSchedule }> {
  assertValid(input);
  return db.transaction('rw', HABIT_TABLES(db), async () => {
    const last = await db.habit.orderBy('sort_order').last();
    const habit = await writeRecord(db, ctx, 'habit', () => {
      const record = createRecord<Habit>(ctx, {
        name: input.name,
        icon: input.icon,
        color: input.color,
        kind: input.amount ? 'quantity' : 'yes_no',
        unit: input.amount ? input.amount.unit.trim() : null,
        archived: false,
        when_cue: input.when_cue,
        area_id: input.area_id ?? null,
        sort_order: (last?.sort_order ?? 0) + 1,
        reminder_time: input.reminder?.time ?? null,
        reminder_enabled: input.reminder?.enabled ?? false,
      });
      return { record, fields: Object.keys(record.field_hlc) };
    });
    const schedule = await appendRecord(db, ctx, 'habit_schedule', () =>
      createAppendOnly<HabitSchedule>(
        ctx,
        scheduleBody(habit.id, today, input.schedule, input.amount?.target ?? null),
      ),
    );
    return { habit, schedule };
  });
}

/**
 * Edit a habit. Names, colours and cues are per-field edits. A changed schedule appends a new
 * version effective from today, so past days keep the rule they had (conflict rule 4).
 */
export async function updateHabit(
  db: GritDb,
  ctx: RecordContext,
  habitId: string,
  input: HabitInput,
  today: LocalDate,
  unarchive = false,
): Promise<{ habit: Habit; schedule: HabitSchedule | null } | null> {
  assertValid(input);
  return db.transaction('rw', [...HABIT_TABLES(db), db.checkin], async () => {
    const current = await db.habit.get(habitId);
    if (!current || current.deleted_at) return null;
    const nowAmount =
      input.amount !== undefined ? input.amount !== null : current.kind === 'quantity';
    if (nowAmount !== (current.kind === 'quantity')) {
      // The kind is locked once any check-in exists, even one later removed.
      const logged = await db.checkin
        .where('[habit_id+local_date]')
        .between([habitId, ''], [habitId, '\uffff'])
        .count();
      if (logged > 0) throw new RangeError('A habit with check-ins cannot switch kind');
    }
    const habit = await writeRecord(db, ctx, 'habit', () =>
      updateRecord(ctx, current, {
        name: input.name,
        icon: input.icon,
        color: input.color,
        when_cue: input.when_cue,
        ...(input.amount !== undefined
          ? {
              kind: input.amount ? 'quantity' : 'yes_no',
              unit: input.amount ? input.amount.unit.trim() : null,
            }
          : {}),
        ...(input.reminder
          ? { reminder_enabled: input.reminder.enabled, reminder_time: input.reminder.time }
          : {}),
        ...(input.area_id !== undefined ? { area_id: input.area_id } : {}),
        ...(unarchive ? { archived: false } : {}),
      }),
    );
    const versions = await db.habit_schedule.where('habit_id').equals(habitId).toArray();
    const inForce = scheduleInForce(versions, today);
    const target = nowAmount ? (input.amount?.target ?? inForce?.quantity_target ?? null) : null;
    if (sameRule(inForce, input.schedule) && (inForce?.quantity_target ?? null) === target)
      return { habit, schedule: null };
    const schedule = await appendRecord(db, ctx, 'habit_schedule', () =>
      createAppendOnly<HabitSchedule>(ctx, scheduleBody(habitId, today, input.schedule, target)),
    );
    return { habit, schedule };
  });
}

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

/**
 * Log an amount for a day, or take some back (M11). An entry is always appended, never merged, so two
 * offline "+10" logs both count (plan rule 3): the day's total is adds minus removes. A removal can't
 * take more than the day holds on this device. Only today and the 6 days before it can be logged.
 */
export async function logAmount(
  db: GritDb,
  ctx: RecordContext,
  habitId: string,
  date: LocalDate,
  value: number,
  action: Checkin['action'],
  today: LocalDate,
): Promise<Checkin> {
  if (!canLogOn(date, today)) throw new RangeError(`${date} can't be logged on ${today}`);
  if (!Number.isInteger(value) || value < 1 || value > MAX_AMOUNT)
    throw new RangeError('An amount is a whole number from 1 to 1,000,000');
  return db.transaction('rw', db.habit, db.checkin, db.outbox, db.meta, async () => {
    const habit = await db.habit.get(habitId);
    if (!habit || habit.deleted_at || habit.kind !== 'quantity')
      throw new RangeError('Not an amount habit');
    const existing = (
      await db.checkin.where('[habit_id+local_date]').equals([habitId, date]).toArray()
    ).filter((c) => !c.deleted_at);
    if (action === 'remove' && value > dayTotal(existing, habitId, date))
      throw new RangeError('That is more than the day holds');
    return appendRecord(db, ctx, 'checkin', () => {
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
      return createAppendOnly<Checkin>(ctx, { habit_id: habitId, local_date: date, value, action });
    });
  });
}

/** Whether a habit has any check-in at all, removed or not: an amount habit's kind locks then. */
export async function hasCheckins(db: GritDb, habitId: string): Promise<boolean> {
  return (
    (await db.checkin
      .where('[habit_id+local_date]')
      .between([habitId, ''], [habitId, '￿'])
      .count()) > 0
  );
}
