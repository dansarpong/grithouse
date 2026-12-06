import type { Checkin, HabitSchedule, IsoWeekday, LocalDate } from './types';

/** Logging is allowed for today and up to this many days before it: the 7 cells of the week strip. */
export const MAX_BACKFILL_DAYS = 6;

const DAY_MS = 86_400_000;

function utcDay(date: LocalDate): number {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d);
}

function fromUtcDay(ms: number): LocalDate {
  const d = new Date(ms);
  const p = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${p(d.getUTCFullYear(), 4)}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
}

/**
 * The local calendar date of an instant, in the timezone the device is in right now. A check-in
 * stores this string, so a later change of timezone never moves it (rule 7).
 */
export function localDateOf(at: Date): LocalDate {
  const p = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${p(at.getFullYear(), 4)}-${p(at.getMonth() + 1)}-${p(at.getDate())}`;
}

/** Calendar arithmetic on dates, immune to daylight-saving shifts. */
export function addDays(date: LocalDate, days: number): LocalDate {
  return fromUtcDay(utcDay(date) + days * DAY_MS);
}

/** Whole days from `a` to `b` (positive when `b` is later). */
export function daysBetween(a: LocalDate, b: LocalDate): number {
  return Math.round((utcDay(b) - utcDay(a)) / DAY_MS);
}

export function weekdayOf(date: LocalDate): IsoWeekday {
  const js = new Date(utcDay(date)).getUTCDay();
  return (js === 0 ? 7 : js) as IsoWeekday;
}

/** First day of the week containing `date`; `weekStart` is 1 = Monday ... 7 = Sunday. */
export function weekStartOf(date: LocalDate, weekStart: IsoWeekday = 1): LocalDate {
  return addDays(date, -((weekdayOf(date) - weekStart + 7) % 7));
}

export function weekDates(date: LocalDate, weekStart: IsoWeekday = 1): LocalDate[] {
  const first = weekStartOf(date, weekStart);
  return Array.from({ length: 7 }, (_, i) => addDays(first, i));
}

/** Today and the 6 days before it, oldest first: the week strip. Every one of them is loggable. */
export function stripDates(today: LocalDate): LocalDate[] {
  return Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
}

/** Today or up to 6 days back; never the future. */
export function canLogOn(date: LocalDate, today: LocalDate): boolean {
  const back = daysBetween(date, today);
  return back >= 0 && back <= MAX_BACKFILL_DAYS;
}

/** The last day a date can still be logged on. */
export function lastLoggableDay(date: LocalDate): LocalDate {
  return addDays(date, MAX_BACKFILL_DAYS);
}

export type ScheduleVersion = Pick<
  HabitSchedule,
  'id' | 'created_hlc' | 'effective_from' | 'rule' | 'times_per_week' | 'days' | 'deleted_at'
>;

/**
 * The schedule rule in force on `date`: the newest version whose effective-from is on or before
 * it (plan conflict rule 4). Two versions made the same day: the later stamp wins. Null before
 * the habit's first version, so the habit isn't due on days before it existed.
 */
export function scheduleInForce<T extends ScheduleVersion>(
  versions: readonly T[],
  date: LocalDate,
): T | null {
  let best: T | null = null;
  for (const v of versions) {
    if (v.deleted_at || v.effective_from > date) continue;
    if (
      !best ||
      v.effective_from > best.effective_from ||
      (v.effective_from === best.effective_from &&
        (v.created_hlc > best.created_hlc ||
          (v.created_hlc === best.created_hlc && v.id > best.id)))
    )
      best = v;
  }
  return best;
}

/** Whether a rule lists the habit on `date`. A times-a-week habit is listed every day of its week. */
export function isDueUnder(rule: ScheduleVersion | null, date: LocalDate): boolean {
  if (!rule) return false;
  if (rule.rule === 'set_days') return (rule.days ?? []).includes(weekdayOf(date));
  return true;
}

/** Whether the habit is due on `date` under the schedule in force that day. */
export function isDue(versions: readonly ScheduleVersion[], date: LocalDate): boolean {
  return isDueUnder(scheduleInForce(versions, date), date);
}

export type DayState = 'done' | 'not_done';

export type CheckinEvent = Pick<
  Checkin,
  'id' | 'habit_id' | 'local_date' | 'action' | 'created_hlc' | 'deleted_at'
>;

/**
 * A yes/no habit's state for a day: the latest add or remove by stamp (rule 3), so two devices
 * that toggled offline agree once they merge. No event means not done.
 */
export function dayState(
  events: readonly CheckinEvent[],
  habitId: string,
  date: LocalDate,
): DayState {
  let latest: CheckinEvent | null = null;
  for (const e of events) {
    if (e.habit_id !== habitId || e.local_date !== date || e.deleted_at) continue;
    if (
      !latest ||
      e.created_hlc > latest.created_hlc ||
      (e.created_hlc === latest.created_hlc && e.id > latest.id)
    )
      latest = e;
  }
  return latest?.action === 'add' ? 'done' : 'not_done';
}

export interface WeekProgress {
  done: number;
  target: number;
  /** The weekly target is reached. */
  hit: boolean;
}

/**
 * "3 of 4 this week" for the week containing `date`. The target is the same whichever day of
 * the week you look at: it comes from the rule in force on the week's last day, or on `today`
 * when the week isn't over (a rule that starts later in the week is only known from then on).
 * - Times a week: target N; every day's tick counts.
 * - Daily and set days: the target is the days of the week that were due, each judged by the
 *   rule in force that day; a tick counts on a day that was due.
 * A week with no schedule yet has a target of 0.
 */
export function weeklyProgress(
  versions: readonly ScheduleVersion[],
  events: readonly CheckinEvent[],
  habitId: string,
  date: LocalDate,
  weekStart: IsoWeekday = 1,
  today?: LocalDate,
): WeekProgress {
  const days = weekDates(date, weekStart);
  const last = days[6]!;
  const reference = scheduleInForce(versions, today && today < last ? today : last);
  if (!reference) return { done: 0, target: 0, hit: false };
  let done = 0;
  let due = 0;
  for (const day of days) {
    if (!isDue(versions, day)) continue;
    due += 1;
    if (dayState(events, habitId, day) === 'done') done += 1;
  }
  const target =
    reference.rule === 'times_per_week' ? Math.max(1, reference.times_per_week ?? 1) : due;
  return { done, target, hit: target > 0 && done >= target };
}

export interface ScheduledHabit {
  id: string;
  schedules: readonly ScheduleVersion[];
}

/** Habits due on `date` and how many of them are done: the week strip's mini bar. */
export function dayProgress(
  habits: readonly ScheduledHabit[],
  events: readonly CheckinEvent[],
  date: LocalDate,
): { done: number; due: number } {
  let done = 0;
  let due = 0;
  for (const h of habits) {
    if (!isDue(h.schedules, date)) continue;
    due += 1;
    if (dayState(events, h.id, date) === 'done') done += 1;
  }
  return { done, due };
}

export interface ScheduleInput {
  rule: HabitSchedule['rule'];
  times_per_week: number | null;
  days: IsoWeekday[] | null;
}

/** Whether two rules mean the same thing, so an edit that doesn't change it adds no version. */
export function sameRule(a: ScheduleInput | null, b: ScheduleInput): boolean {
  if (!a || a.rule !== b.rule) return false;
  if (a.rule === 'times_per_week') return a.times_per_week === b.times_per_week;
  if (a.rule === 'set_days') {
    const x = [...(a.days ?? [])].sort().join();
    const y = [...(b.days ?? [])].sort().join();
    return x === y;
  }
  return true;
}
