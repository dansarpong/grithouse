import { linkCovers, type LinkLike } from './goals';
import {
  daysBetween,
  weekStartOf,
  weeklyProgress,
  type CheckinEvent,
  type ScheduleVersion,
} from './habits';
import type { IsoWeekday, LocalDate } from './types';

export const XP_TICK = 10;
export const XP_TICK_LINKED = 15;
export const XP_WEEK_TARGET = 50;
export const XP_MOOD = 5;

/** A (habit, day) that a check-in was ever added for, undone or not. */
export interface TickDay {
  habit_id: string;
  local_date: LocalDate;
}

export interface XpInput {
  /** Every (habit, day) with an 'add' check-in in the log. Duplicates and undone ticks are fine. */
  ticks: readonly TickDay[];
  schedulesOf: (habitId: string) => readonly ScheduleVersion[];
  links: readonly (LinkLike & { habit_id: string })[];
  /** Every day a mood was ever set (a clear or a change later doesn't remove it). */
  moodDates: readonly LocalDate[];
  weekStart: IsoWeekday;
  today: LocalDate;
}

export interface XpTotals {
  total: number;
  /** Distinct (habit, day) pairs. */
  ticks: number;
  /** Of those, the ones on a day the habit was linked to a goal. */
  linked: number;
  /** Habit-weeks whose target was met by the ticks ever added. */
  weeks: number;
  moods: number;
  /** The earliest day anything earned XP. */
  first: LocalDate | null;
}

/**
 * XP, derived and never stored. It is counted from what was ever logged, not from what is
 * ticked now, so undoing a tick or unlinking a habit later never takes XP away:
 * - a tick earns 10, or 15 when a link was in force on that day, once per (habit, day);
 * - a habit's week earns 50 once the ticks ever added meet that week's target (the rule
 *   `weeklyProgress` uses), once per habit and week;
 * - a day with a mood earns 5, once per day.
 * Only deleting the data itself (after its 30 days) lowers it.
 */
export function computeXp(input: XpInput): XpTotals {
  const days = new Set<string>();
  const byWeek = new Map<string, { habit: string; week: LocalDate; dates: Set<LocalDate> }>();
  let ticks = 0;
  let linked = 0;
  let first: LocalDate | null = null;
  const seen = (d: LocalDate) => {
    if (first === null || d < first) first = d;
  };
  for (const t of input.ticks) {
    const key = `${t.habit_id}|${t.local_date}`;
    if (days.has(key)) continue;
    days.add(key);
    ticks += 1;
    seen(t.local_date);
    if (input.links.some((l) => l.habit_id === t.habit_id && linkCovers(l, t.local_date)))
      linked += 1;
    const week = weekStartOf(t.local_date, input.weekStart);
    const wk = `${t.habit_id}|${week}`;
    const entry = byWeek.get(wk);
    if (entry) entry.dates.add(t.local_date);
    else byWeek.set(wk, { habit: t.habit_id, week, dates: new Set([t.local_date]) });
  }
  let weeks = 0;
  for (const { habit, week, dates } of byWeek.values()) {
    const events: CheckinEvent[] = [...dates].map((d) => ({
      id: d,
      habit_id: habit,
      local_date: d,
      action: 'add',
      created_hlc: '',
      deleted_at: null,
    }));
    if (
      weeklyProgress(input.schedulesOf(habit), events, habit, week, input.weekStart, input.today)
        .hit
    )
      weeks += 1;
  }
  const moodDays = new Set(input.moodDates);
  for (const d of moodDays) seen(d);
  const total =
    (ticks - linked) * XP_TICK +
    linked * XP_TICK_LINKED +
    weeks * XP_WEEK_TARGET +
    moodDays.size * XP_MOOD;
  return { total, ticks, linked, weeks, moods: moodDays.size, first };
}

/** Whole days the XP spans, first earning day to `today`, both counted. */
export function xpSpanDays(first: LocalDate | null, today: LocalDate): number {
  return first === null ? 0 : Math.max(1, daysBetween(first, today) + 1);
}

/** The XP a level starts at: levels get harder, each step costing 60 XP more than the last. */
export function levelStart(level: number): number {
  return (level - 1) * (30 * level + 40);
}

export interface Level {
  level: number;
  /** XP the level began at, and where the next one begins. */
  start: number;
  next: number;
}

export function levelAt(xp: number): Level {
  let level = 1;
  while (levelStart(level + 1) <= xp) level += 1;
  return { level, start: levelStart(level), next: levelStart(level + 1) };
}
