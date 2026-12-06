import {
  addDays,
  createAppendOnly,
  createRecord,
  dayState,
  sameRule,
  scheduleInForce,
  setDeleted,
  settingsId,
  updateRecord,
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
  schedule: ScheduleInput;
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
  const [habits, schedules, checkins, settings] = await Promise.all([
    db.habit.filter((h) => !h.deleted_at).toArray(),
    db.habit_schedule.filter((s) => !s.deleted_at).toArray(),
    db.checkin
      .where('local_date')
      .aboveOrEqual(addDays(today, -LOAD_DAYS_BACK))
      .filter((c) => !c.deleted_at)
      .toArray(),
    db.user_settings.get(settingsId(userId)),
  ]);
  const live = new Set(habits.map((h) => h.id));
  return {
    habits: habits.sort((a, b) => a.sort_order - b.sort_order || (a.id < b.id ? -1 : 1)),
    schedules: schedules.filter((s) => live.has(s.habit_id)),
    checkins: checkins.filter((c) => live.has(c.habit_id)),
    weekStart: settings && !settings.deleted_at ? settings.week_start : 1,
  };
}

const scheduleBody = (habitId: string, today: LocalDate, s: ScheduleInput) => ({
  habit_id: habitId,
  effective_from: today,
  rule: s.rule,
  times_per_week: s.rule === 'times_per_week' ? s.times_per_week : null,
  days: s.rule === 'set_days' ? [...(s.days ?? [])].sort() : null,
  quantity_target: null,
});

const HABIT_TABLES = (db: GritDb) => [db.habit, db.habit_schedule, db.outbox, db.meta];

/** A new habit and its first schedule version (effective from today), saved together. */
export async function createHabit(
  db: GritDb,
  ctx: RecordContext,
  input: HabitInput,
  today: LocalDate,
): Promise<{ habit: Habit; schedule: HabitSchedule }> {
  return db.transaction('rw', HABIT_TABLES(db), async () => {
    const last = await db.habit.orderBy('sort_order').last();
    const habit = await writeRecord(db, ctx, 'habit', () => {
      const record = createRecord<Habit>(ctx, {
        name: input.name,
        icon: input.icon,
        color: input.color,
        kind: 'yes_no',
        unit: null,
        archived: false,
        when_cue: input.when_cue,
        area_id: null,
        sort_order: (last?.sort_order ?? 0) + 1,
        reminder_time: null,
        reminder_enabled: false,
      });
      return { record, fields: Object.keys(record.field_hlc) };
    });
    const schedule = await appendRecord(db, ctx, 'habit_schedule', () =>
      createAppendOnly<HabitSchedule>(ctx, scheduleBody(habit.id, today, input.schedule)),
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
): Promise<{ habit: Habit; schedule: HabitSchedule | null } | null> {
  return db.transaction('rw', HABIT_TABLES(db), async () => {
    const current = await db.habit.get(habitId);
    if (!current || current.deleted_at) return null;
    const habit = await writeRecord(db, ctx, 'habit', () =>
      updateRecord(ctx, current, {
        name: input.name,
        icon: input.icon,
        color: input.color,
        when_cue: input.when_cue,
      }),
    );
    const versions = await db.habit_schedule.where('habit_id').equals(habitId).toArray();
    const inForce = scheduleInForce(versions, today);
    if (sameRule(inForce, input.schedule)) return { habit, schedule: null };
    const schedule = await appendRecord(db, ctx, 'habit_schedule', () =>
      createAppendOnly<HabitSchedule>(ctx, scheduleBody(habitId, today, input.schedule)),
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

/**
 * Add or remove a yes/no check-in for a day. A new event is appended only when it changes the
 * day's state, so a double tap or a replay never piles up events. Returns null when nothing
 * was written.
 */
export async function setCheckin(
  db: GritDb,
  ctx: RecordContext,
  habitId: string,
  date: LocalDate,
  done: boolean,
): Promise<Checkin | null> {
  return db.transaction('rw', db.checkin, db.outbox, db.meta, async () => {
    const existing = await db.checkin
      .where('[habit_id+local_date]')
      .equals([habitId, date])
      .toArray();
    if ((dayState(existing, habitId, date) === 'done') === done) return null;
    return appendRecord(db, ctx, 'checkin', () =>
      createAppendOnly<Checkin>(ctx, {
        habit_id: habitId,
        local_date: date,
        value: 1,
        action: done ? 'add' : 'remove',
      }),
    );
  });
}
