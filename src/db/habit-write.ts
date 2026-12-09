import {
  createAppendOnly,
  createRecord,
  sameRule,
  scheduleInForce,
  updateRecord,
  MAX_AMOUNT,
  MAX_UNIT_LENGTH,
  type Habit,
  type HabitSchedule,
  type LocalDate,
  type RecordContext,
  type ScheduleInput,
} from '../core';
import { HABIT_TABLES, type HabitInput } from './habits';
import { hasCheckins } from './habit-logged';
import type { GritDb } from './schema';
import { appendRecord, writeRecord } from './write';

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
      if (await hasCheckins(db, habitId))
        throw new RangeError('A habit with check-ins cannot switch kind');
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
