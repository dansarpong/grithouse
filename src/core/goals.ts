import { parseHlc } from './hlc';
import {
  addDays,
  daysBetween,
  dayState,
  isDue,
  localDateOf,
  scheduleInForce,
  weekDates,
  weekStartOf,
  weeklyProgress,
  type CheckinEvent,
  type ScheduleVersion,
} from './habits';
import type { Goal, GoalStatus, HabitGoalLink, IsoWeekday, LocalDate } from './types';

/** The goal types that ship in Phase 1; amount, streak and mixed arrive in M11. */
export const GOAL_TYPES_P1 = ['total', 'consistency'] as const;

export type LinkLike = Pick<
  HabitGoalLink,
  'id' | 'habit_id' | 'goal_id' | 'linked_on' | 'unlinked_on' | 'deleted_at'
>;

export type GoalLike = Pick<
  Goal,
  'id' | 'type' | 'target' | 'starts_on' | 'ends_on' | 'status' | 'achieved_on' | 'field_hlc'
>;

/**
 * Whether a link was in force on `date`: from the day it was made up to, not including, the day it
 * was unlinked. A tick counts for the goal only on such a day.
 */
export function linkCovers(link: LinkLike, date: LocalDate): boolean {
  if (link.deleted_at || link.linked_on > date) return false;
  return link.unlinked_on === null || date < link.unlinked_on;
}

function stampDate(stamp: string | undefined): LocalDate | null {
  if (!stamp) return null;
  try {
    return localDateOf(new Date(parseHlc(stamp).physical));
  } catch {
    return null;
  }
}

/** The day a goal stopped counting: when it was achieved or dropped (the day of that edit). */
export function closedOn(
  goal: Pick<GoalLike, 'status' | 'achieved_on' | 'field_hlc'>,
): LocalDate | null {
  if (goal.status === 'achieved') return goal.achieved_on ?? stampDate(goal.field_hlc.status);
  if (goal.status === 'dropped') return stampDate(goal.field_hlc.status);
  return null;
}

/** The check-in dates a goal counts, inclusive; null is open on that side. */
export function goalWindow(goal: GoalLike): { from: LocalDate | null; to: LocalDate | null } {
  const stop = closedOn(goal);
  const to =
    goal.ends_on && stop ? (goal.ends_on < stop ? goal.ends_on : stop) : (goal.ends_on ?? stop);
  return { from: goal.starts_on, to };
}

export interface GoalMove {
  /** The day the tick was for (total), or the day the week's target was reached (consistency). */
  date: LocalDate;
  habit_id: string;
  /** The goal's count once this move is in. */
  total: number;
  /** A tick logged on a later day than it is for: the day it was logged. */
  loggedOn: LocalDate | null;
  /** Consistency: the first day of the week this move closes. */
  week: LocalDate | null;
  /** Consistency: the habit's ticks that week and its target. */
  weekDone: number | null;
  weekTarget: number | null;
}

export interface GoalContext {
  today: LocalDate;
  weekStart: IsoWeekday;
  /** A habit's schedule versions. */
  schedulesOf: (habitId: string) => readonly ScheduleVersion[];
  /** Check-ins of the linked habits, from the earliest day any link covers. */
  events: readonly CheckinEvent[];
}

function inWindow(window: { from: LocalDate | null; to: LocalDate | null }, date: LocalDate) {
  return (!window.from || date >= window.from) && (!window.to || date <= window.to);
}

/** The check-ins of one habit that count for the goal: inside its window and while a link covered the day. */
function countedEvents(
  habitId: string,
  links: readonly LinkLike[],
  window: { from: LocalDate | null; to: LocalDate | null },
  events: readonly CheckinEvent[],
): CheckinEvent[] {
  const mine = links.filter((l) => l.habit_id === habitId);
  return events.filter(
    (e) =>
      e.habit_id === habitId &&
      !e.deleted_at &&
      inWindow(window, e.local_date) &&
      mine.some((l) => linkCovers(l, e.local_date)),
  );
}

const latestAdd = (events: readonly CheckinEvent[], date: LocalDate): CheckinEvent | undefined => {
  let latest: CheckinEvent | undefined;
  for (const e of events)
    if (
      e.local_date === date &&
      e.action === 'add' &&
      (!latest || e.created_hlc > latest.created_hlc)
    )
      latest = e;
  return latest;
};

const loggedLater = (e: CheckinEvent | undefined, date: LocalDate): LocalDate | null => {
  const at = e ? stampDate(e.created_hlc) : null;
  return at && at > date ? at : null;
};

/**
 * Every move of a goal, oldest first, with the running count.
 * - Total: each day a linked habit is done counts 1 (the day's state is the latest add or remove).
 * - Consistency: each week counts 1 when at least one linked habit reached its weekly target that
 *   week (`weeklyProgress`), judged on its counted ticks only, so a tick made before the link or
 *   outside the goal's dates never helps. Two habits that both hit the week still count 1.
 * Derived on every read, never stored, so back-dated ticks, unticks and schedule edits all move it.
 */
export function goalMoves(
  goal: GoalLike,
  links: readonly LinkLike[],
  ctx: GoalContext,
): GoalMove[] {
  const mine = links.filter((l) => l.goal_id === goal.id && !l.deleted_at);
  if (mine.length === 0) return [];
  const window = goalWindow(goal);
  const habitIds = [...new Set(mine.map((l) => l.habit_id))];
  const moves: GoalMove[] = [];

  if (goal.type === 'consistency') {
    const from =
      window.from ?? mine.reduce((a, l) => (l.linked_on < a ? l.linked_on : a), ctx.today);
    const stop = window.to && window.to < ctx.today ? window.to : ctx.today;
    if (from > stop) return [];
    const perHabit = habitIds.map((id) => ({
      id,
      versions: ctx.schedulesOf(id),
      events: countedEvents(id, mine, window, ctx.events),
    }));
    for (let week = weekStartOf(from, ctx.weekStart); week <= stop; week = addDays(week, 7)) {
      let best: GoalMove | null = null;
      for (const h of perHabit) {
        const p = weeklyProgress(h.versions, h.events, h.id, week, ctx.weekStart, ctx.today);
        if (!p.hit) continue;
        const days = weekDates(week, ctx.weekStart);
        const last = days[6]!;
        const rule = scheduleInForce(h.versions, ctx.today < last ? ctx.today : last)?.rule;
        let acc = 0;
        let hitDay = last;
        for (const d of days) {
          if (
            dayState(h.events, h.id, d) === 'done' &&
            (rule === 'times_per_week' || isDue(h.versions, d))
          )
            acc += 1;
          if (acc >= p.target) {
            hitDay = d;
            break;
          }
        }
        if (!best || hitDay < best.date)
          best = {
            date: hitDay,
            habit_id: h.id,
            total: 0,
            loggedOn: loggedLater(latestAdd(h.events, hitDay), hitDay),
            week,
            weekDone: p.done,
            weekTarget: p.target,
          };
      }
      if (best) moves.push({ ...best, total: moves.length + 1 });
    }
    return moves;
  }

  // Total (and anything else that counts ticks one by one).
  const days: { date: LocalDate; habit_id: string; loggedOn: LocalDate | null }[] = [];
  for (const id of habitIds) {
    const events = countedEvents(id, mine, window, ctx.events);
    const dates = [...new Set(events.map((e) => e.local_date))];
    for (const date of dates) {
      if (dayState(events, id, date) !== 'done') continue;
      const latest = latestAdd(events, date);
      days.push({ date, habit_id: id, loggedOn: loggedLater(latest, date) });
    }
  }
  days.sort((a, b) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : a.habit_id < b.habit_id ? -1 : 1,
  );
  return days.map((d, i) => ({
    ...d,
    total: i + 1,
    week: null,
    weekDone: null,
    weekTarget: null,
  }));
}

export interface GoalProgress {
  count: number;
  target: number;
  /** 0 to 100, for the bar. */
  pct: number;
  /** The target is reached. */
  reached: boolean;
}

export function progressOf(goal: GoalLike, moves: readonly GoalMove[]): GoalProgress {
  const count = moves.length === 0 ? 0 : moves[moves.length - 1]!.total;
  const target = goal.target;
  const pct = target > 0 ? Math.min(100, Math.round((count / target) * 100)) : 0;
  return { count, target, pct, reached: target > 0 && count >= target };
}

export function goalProgress(
  goal: GoalLike,
  links: readonly LinkLike[],
  ctx: GoalContext,
): GoalProgress {
  return progressOf(goal, goalMoves(goal, links, ctx));
}

/**
 * Not started until something has counted (or while the start date is ahead); achieved and dropped
 * are the user's call and stay as set.
 */
export function effectiveStatus(goal: GoalLike, count: number, today: LocalDate): GoalStatus {
  if (goal.status === 'achieved' || goal.status === 'dropped') return goal.status;
  if (goal.starts_on && today < goal.starts_on) return 'not_started';
  return count > 0 ? 'in_progress' : 'not_started';
}

/** Weeks from today to the end date, rounded up; 0 once it has passed; null without an end date. */
export function weeksLeft(goal: GoalLike, today: LocalDate): number | null {
  if (!goal.ends_on) return null;
  return Math.max(0, Math.ceil(daysBetween(today, goal.ends_on) / 7));
}

/** What it takes each week from now on to reach the target by the end date; null with no weeks left or no end. */
export function paceNeeded(goal: GoalLike, count: number, today: LocalDate): number | null {
  const weeks = weeksLeft(goal, today);
  if (weeks === null || weeks === 0) return null;
  return Math.round((Math.max(0, goal.target - count) / weeks) * 10) / 10;
}

/** Whether a goal is still open: counted on Today, offered for linking, listed under Active. */
export function isActive(goal: Pick<Goal, 'status' | 'deleted_at'>): boolean {
  return !goal.deleted_at && goal.status !== 'achieved' && goal.status !== 'dropped';
}

export interface LinkChange {
  /** Habit ids to link now (new link rows from `today`). */
  add: string[];
  /** Link rows to close as of `today`. */
  close: string[];
}

/**
 * What it takes to make a goal's set of habits (or a habit's set of goals) equal `wanted`:
 * open links already there stay as they are, a link that isn't wanted any more is closed from
 * today, and one that was closed before gets a fresh row so the earlier span keeps its history.
 * `key` picks the id on the side being changed.
 */
export function diffLinks(
  existing: readonly LinkLike[],
  wanted: readonly string[],
  key: (l: LinkLike) => string,
  today: LocalDate,
): LinkChange {
  const open = existing.filter((l) => !l.deleted_at && linkCovers(l, today));
  const openKeys = new Set(open.map(key));
  const want = new Set(wanted);
  return {
    add: [...want].filter((k) => !openKeys.has(k)),
    close: open.filter((l) => !want.has(key(l))).map((l) => l.id),
  };
}

/** A week's per-week tick counts for the goal's chart, oldest first, ending with the week of `today`. */
export function ticksPerWeek(
  moves: readonly GoalMove[],
  today: LocalDate,
  weekStart: IsoWeekday,
  weeks = 8,
): { week: LocalDate; count: number }[] {
  const last = weekStartOf(today, weekStart);
  const out = Array.from({ length: weeks }, (_, i) => ({
    week: addDays(last, (i - (weeks - 1)) * 7),
    count: 0,
  }));
  for (const m of moves) {
    const w = weekStartOf(m.date, weekStart);
    const cell = out.find((c) => c.week === w);
    if (cell) cell.count += 1;
  }
  return out;
}

/**
 * The goals list order: Active by end date (soonest first, no end last) then name; Achieved and
 * Dropped newest first.
 */
export function compareGoals(
  a: Pick<Goal, 'name' | 'ends_on' | 'status' | 'field_hlc' | 'achieved_on'>,
  b: Pick<Goal, 'name' | 'ends_on' | 'status' | 'field_hlc' | 'achieved_on'>,
): number {
  const closedA = a.status === 'achieved' || a.status === 'dropped';
  const closedB = b.status === 'achieved' || b.status === 'dropped';
  if (closedA && closedB) {
    const da = closedOn(a) ?? '';
    const db = closedOn(b) ?? '';
    if (da !== db) return da < db ? 1 : -1;
    return a.name.localeCompare(b.name);
  }
  if (closedA !== closedB) return closedA ? 1 : -1;
  if (a.ends_on !== b.ends_on) {
    if (!a.ends_on) return 1;
    if (!b.ends_on) return -1;
    return a.ends_on < b.ends_on ? -1 : 1;
  }
  return a.name.localeCompare(b.name);
}
