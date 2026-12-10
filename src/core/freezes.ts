import {
  MAX_BACKFILL_DAYS,
  addDays,
  dayState,
  isDue,
  prevWeek,
  weekEnd,
  type CheckinEvent,
  type ScheduleVersion,
  type WeekRule,
} from './habits';
import type { FreezeEvent, LocalDate } from './types';

/** Most freezes held at once (owner, 9 Dec 2026). */
export const MAX_FREEZES = 3;

export type FreezeRow = Pick<
  FreezeEvent,
  'id' | 'kind' | 'local_date' | 'covers_date' | 'created_hlc' | 'deleted_at'
>;

export interface Reversed {
  id: string;
  /** The day the reversed spend covered. */
  date: LocalDate;
}

export interface FreezeState {
  /** Freezes left to spend, 0 to `MAX_FREEZES`. */
  balance: number;
  /** Days a freeze covers. */
  covered: ReadonlySet<LocalDate>;
  /** Weeks (by their first day) that earned a freeze. */
  earned: ReadonlySet<LocalDate>;
  /** Spends given back because the balance couldn't pay them, latest last. */
  reversed: readonly Reversed[];
}

/** The same order on every device: stamp, then id. */
function inOrder(events: readonly FreezeRow[]): FreezeRow[] {
  return events
    .filter((e) => !e.deleted_at)
    .sort((a, b) =>
      a.created_hlc < b.created_hlc
        ? -1
        : a.created_hlc > b.created_hlc
          ? 1
          : a.id < b.id
            ? -1
            : a.id > b.id
              ? 1
              : 0,
    );
}

/**
 * The balance and the covered days, derived from the append-only log, never stored (plan rule 8).
 * Replayed in stamp order:
 * - `earned` (its `covers_date` is the perfect week's first day) adds one, at most `MAX_FREEZES`;
 *   a week that earned twice (two devices) counts once.
 * - `spent` covers its day and costs one. A day already covered costs nothing (two devices that
 *   covered the same day); with none left the spend is reversed, so overspending offline hands
 *   back the latest spends.
 * - `unspent` is the Undo: it uncovers the day and gives the freeze back.
 */
export function freezeState(events: readonly FreezeRow[]): FreezeState {
  let balance = 0;
  const covered = new Set<LocalDate>();
  const earned = new Set<LocalDate>();
  const reversed: Reversed[] = [];
  for (const e of inOrder(events)) {
    if (e.kind === 'earned') {
      const week = e.covers_date;
      if (!week || earned.has(week)) continue;
      earned.add(week);
      balance = Math.min(MAX_FREEZES, balance + 1);
    } else if (e.kind === 'spent') {
      const day = e.covers_date;
      if (!day || covered.has(day)) continue;
      if (balance <= 0) {
        reversed.push({ id: e.id, date: day });
        continue;
      }
      balance -= 1;
      covered.add(day);
    } else if (e.kind === 'unspent') {
      const day = e.covers_date;
      if (!day || !covered.has(day)) continue;
      covered.delete(day);
      balance = Math.min(MAX_FREEZES, balance + 1);
    }
  }
  return { balance, covered, earned, reversed };
}

export interface DayHabit {
  id: string;
  name: string;
  schedules: readonly ScheduleVersion[];
}

/** The live habits due on `date`, in the order given. */
export function dueOn(habits: readonly DayHabit[], date: LocalDate): DayHabit[] {
  return habits.filter((h) => isDue(h.schedules, date));
}

/**
 * The days a freeze can cover, latest first: yesterday back to 6 days ago, not covered already,
 * with a habit due and not done. Today is never offered (it isn't over), and a day the user
 * hid with × stays hidden.
 */
export function coverableDays(
  today: LocalDate,
  habits: readonly DayHabit[],
  events: readonly CheckinEvent[],
  covered: ReadonlySet<LocalDate>,
  hidden: readonly LocalDate[] = [],
): LocalDate[] {
  const out: LocalDate[] = [];
  for (let back = 1; back <= MAX_BACKFILL_DAYS; back++) {
    const day = addDays(today, -back);
    if (covered.has(day) || hidden.includes(day)) continue;
    if (dueOn(habits, day).some((h) => dayState(events, h.id, day) === 'not_done')) out.push(day);
  }
  return out;
}

/** The week to judge for a freeze at `today`: the one that just closed. */
export function weekToJudge(today: LocalDate, weekStart: WeekRule = 1): LocalDate {
  return prevWeek(today, weekStart);
}

/**
 * Every week that closed in the last 7 days (the last one is always there, whatever its length),
 * oldest first. A one-day week made by a change of week
 * start closes the day after the one before it, so judging only the latest would skip that one.
 */
export function weeksToJudge(today: LocalDate, weekStart: WeekRule = 1): LocalDate[] {
  const out: LocalDate[] = [];
  const earliest = addDays(today, -(MAX_BACKFILL_DAYS + 1));
  for (
    let w = prevWeek(today, weekStart);
    weekEnd(w, weekStart) >= earliest;
    w = prevWeek(w, weekStart)
  )
    out.unshift(w);
  return out;
}

export interface WeekFigure {
  /** Ticks counted. */
  done: number;
  /** What the week asks; 0 when it asks nothing (covered, or not due). */
  target: number;
}

/**
 * A perfect week: at least one habit asked something, and every habit that was asked hit its
 * target (covered days aren't asked).
 */
export function isPerfectWeek(figures: readonly WeekFigure[]): boolean {
  const asked = figures.filter((f) => f.target > 0);
  return asked.length > 0 && asked.every((f) => f.done >= f.target);
}
