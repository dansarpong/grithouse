import {
  addDays,
  dayState,
  isDue,
  scheduleInForce,
  weekEnd,
  weekStartOf,
  weeklyProgress,
  type WeekRule,
} from './habits';

import type { CheckinEvent, ScheduleVersion } from './habits';
import type { LocalDate } from './types';

/**
 * Reminder scheduling (M9), pure so the server's sweep and the tests share it. A sweep runs about
 * once a minute and asks which reminders are due for one device (its time zone). It never sends:
 * the caller claims each answer in a ledger first, so a reminder goes out at most once per
 * (device, habit, local day) even when sweeps overlap or run twice.
 */

/** A reminder is still sent this long after its time, never later: a missed sweep can't cause a burst. */
export const REMINDER_WINDOW_MIN = 15;
/** The Sunday nudge's time of day, local to the device. */
export const SUNDAY_NUDGE_TIME = '19:00';

const MIN_MS = 60_000;
const TIME = /^([01][0-9]|2[0-3]):([0-5][0-9])$/;

export interface ReminderHabit {
  id: string;
  reminder_time: string | null;
  reminder_enabled: boolean;
  archived: boolean;
  deleted_at: string | null;
  schedules: readonly ScheduleVersion[];
}

export type Reminder =
  | { kind: 'habit'; refId: string; localDate: LocalDate }
  | { kind: 'sunday'; refId: string; localDate: LocalDate };

/** The ledger key of a reminder for one device. */
export const reminderKey = (subscriptionId: string, r: Reminder): string =>
  `${subscriptionId}:${r.kind}:${r.refId}:${r.localDate}`;

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
    formatters.set(timeZone, f);
  }
  return f;
}

/** Whether `timeZone` is a zone this runtime knows. */
export function isTimeZone(timeZone: string): boolean {
  try {
    formatter(timeZone);
    return true;
  } catch {
    return false;
  }
}

/** The calendar date at `at` in `timeZone`. Throws RangeError for an unknown zone. */
export function localDateIn(at: Date, timeZone: string): LocalDate {
  const p = Object.fromEntries(
    formatter(timeZone)
      .formatToParts(at)
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}`;
}

/** The zone's offset from UTC at an instant, in minutes (whole minutes: zones with seconds don't occur now). */
function offsetMin(at: number, timeZone: string): number {
  const minute = Math.floor(at / MIN_MS) * MIN_MS;
  const p = Object.fromEntries(
    formatter(timeZone)
      .formatToParts(new Date(minute))
      .map((x) => [x.type, Number(x.value)]),
  );
  const wall = Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!);
  return (wall - minute) / MIN_MS;
}

/**
 * The instant a local date and `HH:MM` falls on in `timeZone`. A time that happens twice (clocks
 * going back) takes the first; one that doesn't exist (clocks going forward) is shifted by the length of the
 * gap (02:30 becomes 03:30), so the reminder still goes out on that day.
 */
export function instantOf(date: LocalDate, time: string, timeZone: string): number {
  const [y, mo, d] = date.split('-').map(Number) as [number, number, number];
  const [h, m] = time.split(':').map(Number) as [number, number];
  const wall = Date.UTC(y, mo - 1, d, h, m);
  const a = offsetMin(wall, timeZone);
  const b = offsetMin(wall - a * MIN_MS, timeZone);
  const candidates = [...new Set([a, b])]
    .map((off) => ({ off, at: wall - off * MIN_MS }))
    .filter((c) => offsetMin(c.at, timeZone) === c.off);
  if (candidates.length > 0) return Math.min(...candidates.map((c) => c.at));
  return wall - Math.min(a, b) * MIN_MS;
}

/** Whether `now` is inside the window that starts at `time` on `date`. */
function inWindow(now: number, date: LocalDate, time: string, timeZone: string): boolean {
  const start = instantOf(date, time, timeZone);
  return now >= start && now < start + REMINDER_WINDOW_MIN * MIN_MS;
}

/** The local dates whose window could contain `now`: today there, and yesterday when it is just past midnight. */
function candidateDates(now: Date, timeZone: string): LocalDate[] {
  const today = localDateIn(now, timeZone);
  const early = localDateIn(new Date(now.getTime() - REMINDER_WINDOW_MIN * MIN_MS), timeZone);
  return early === today ? [today] : [early, today];
}

/** The local dates on which `time` is inside its window at `now` (none, or one; never two). */
export function windowDates(now: Date, timeZone: string, time: string): LocalDate[] {
  if (!TIME.test(time)) return [];
  return candidateDates(now, timeZone).filter((d) => inWindow(now.getTime(), d, time, timeZone));
}

export interface DueInput {
  now: Date;
  /** The device's IANA time zone. */
  timeZone: string;
  habits: readonly ReminderHabit[];
  /** Check-ins of the habits, at least for the candidate days. */
  events: readonly CheckinEvent[];
  sundayNudge: boolean;
  /** The nudge's time of day on the local last day of the week (Sunday by default); 19:00 by default. */
  sundayTime?: string;
  /** First days of the weeks already reviewed in Results: that week's nudge is skipped. */
  reviewedWeeks?: ReadonlySet<LocalDate>;
  /** The user's week start, 1 = Monday (settings); Monday when they have no settings row. */
  weekStart?: WeekRule;
  /** Ledger keys already claimed (`reminderKey`). */
  sent?: ReadonlySet<string>;
  subscriptionId: string;
}

/**
 * The reminders to send now to one device. A habit's reminder is due when its time has come and
 * is less than the window old, the habit is on, live and due that day, not yet done that day, and
 * not already in the ledger. A times-a-week habit whose target for the week is met gets none for the rest of that week. The Sunday nudge is due on a local Sunday from its time, by the same rule.
 */
export function dueReminders(input: DueInput): Reminder[] {
  const {
    now,
    timeZone,
    habits,
    events,
    sundayNudge,
    sundayTime = SUNDAY_NUDGE_TIME,
    reviewedWeeks,
    sent,
    subscriptionId,
    weekStart = 1,
  } = input;
  const out: Reminder[] = [];
  const dates = candidateDates(now, timeZone);
  const claimed = (r: Reminder) => sent?.has(reminderKey(subscriptionId, r)) ?? false;
  for (const localDate of dates) {
    for (const h of habits) {
      if (!h.reminder_enabled || h.archived || h.deleted_at) continue;
      const time = h.reminder_time;
      if (!time || !TIME.test(time)) continue;
      if (!inWindow(now.getTime(), localDate, time, timeZone)) continue;
      if (!isDue(h.schedules, localDate)) continue;
      if (dayState(events, h.id, localDate) === 'done') continue;
      // A times-a-week habit stops reminding once the week's target is met, judged as Today judges it.
      if (
        scheduleInForce(h.schedules, localDate)?.rule === 'times_per_week' &&
        weeklyProgress(h.schedules, events, h.id, localDate, weekStart, localDate).hit
      )
        continue;
      const r: Reminder = { kind: 'habit', refId: h.id, localDate };
      if (!claimed(r)) out.push(r);
    }
    if (
      sundayNudge &&
      weekEnd(localDate, weekStart) === localDate &&
      inWindow(now.getTime(), localDate, sundayTime, timeZone) &&
      !reviewedWeeks?.has(weekStartOf(localDate, weekStart))
    ) {
      const r: Reminder = { kind: 'sunday', refId: 'sunday', localDate };
      if (!claimed(r)) out.push(r);
    }
  }
  return out;
}

/** The days of check-ins a sweep must read for a time zone: today there and the six days before it, enough for any week. */
export function eventDays(now: Date, timeZone: string): [LocalDate, LocalDate] {
  const today = localDateIn(now, timeZone);
  return [addDays(today, -7), today];
}
