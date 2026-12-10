import { parseHlc } from './hlc';
import {
  addDays,
  daysBetween,
  dayState,
  isDue,
  localDateOf,
  scheduleInForce,
  nextWeek,
  weekDates,
  weekStartOf,
  weeksFrom,
  type CheckinEvent,
  type ScheduleVersion,
  type WeekRule,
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

export function stampDate(stamp: string | undefined): LocalDate | null {
  if (!stamp) return null;
  try {
    return localDateOf(new Date(parseHlc(stamp).physical));
  } catch {
    return null;
  }
}

/** The day a goal stopped counting: the day it was achieved or dropped, kept in `achieved_on`. */
export function closedOn(
  goal: Pick<GoalLike, 'status' | 'achieved_on' | 'field_hlc'>,
): LocalDate | null {
  if (goal.status === 'achieved' || goal.status === 'dropped')
    return goal.achieved_on ?? stampDate(goal.field_hlc.status);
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
  /** Consistency: the week was cut short by the link or the goal's dates; the first or last day it covers. */
  partFrom: LocalDate | null;
  partTo: LocalDate | null;
}

export interface GoalContext {
  today: LocalDate;
  weekStart: WeekRule;
  /** A habit's schedule versions. */
  schedulesOf: (habitId: string) => readonly ScheduleVersion[];
  /** Check-ins of the linked habits, from the earliest day any link covers. */
  events: readonly CheckinEvent[];
}

function inWindow(window: { from: LocalDate | null; to: LocalDate | null }, date: LocalDate) {
  return (!window.from || date >= window.from) && (!window.to || date <= window.to);
}

/** The check-ins of one habit that count for the goal: inside its window and while a link covered the day. */
export function countedEvents(
  habitId: string,
  links: readonly LinkLike[],
  window: { from: LocalDate | null; to: LocalDate | null },
  events: readonly CheckinEvent[],
): CheckinEvent[] {
  const mine = links.filter((l) => l.habit_id === habitId);
  return events.filter(
    (e) =>
      !e.deleted_at &&
      inWindow(window, e.local_date) &&
      mine.some((l) => linkCovers(l, e.local_date)),
  );
}

export const byDate = (events: readonly CheckinEvent[]): Map<LocalDate, CheckinEvent[]> => {
  const out = new Map<LocalDate, CheckinEvent[]>();
  for (const e of events) {
    const list = out.get(e.local_date);
    if (list) list.push(e);
    else out.set(e.local_date, [e]);
  }
  return out;
};

const latestAdd = (events: readonly CheckinEvent[]): CheckinEvent | undefined => {
  let latest: CheckinEvent | undefined;
  for (const e of events)
    if (e.action === 'add' && (!latest || e.created_hlc > latest.created_hlc)) latest = e;
  return latest;
};

const loggedLater = (e: CheckinEvent | undefined, date: LocalDate): LocalDate | null => {
  const at = e ? stampDate(e.created_hlc) : null;
  return at && at > date ? at : null;
};

/** The days that cut a week short: the goal's own dates. Closing it doesn't (the closing week counts only if already met). */
export const cut = (goal: Pick<GoalLike, 'starts_on' | 'ends_on'>) => ({
  from: goal.starts_on,
  to: goal.ends_on,
});

export interface WeekHabit {
  id: string;
  versions: readonly ScheduleVersion[];
  own: readonly LinkLike[];
  days: Map<LocalDate, CheckinEvent[]>;
}

/**
 * What a habit asks of one week as the goal sees it: the days inside the goal's dates and a link in
 * force (a cut-short week asks only for those), and how many of them are done. Null when the habit
 * has no schedule that week or none of its days are visible.
 */
export function habitWeekFigure(
  h: WeekHabit,
  window: { from: LocalDate | null; to: LocalDate | null },
  week: LocalDate,
  ctx: Pick<GoalContext, 'today' | 'weekStart'>,
) {
  const dates = weekDates(week, ctx.weekStart);
  const part = dates.filter((d) => inWindow(window, d) && h.own.some((l) => linkCovers(l, d)));
  const lastDay = dates[dates.length - 1]!;
  const ref = scheduleInForce(h.versions, ctx.today < lastDay ? ctx.today : lastDay);
  if (!ref || part.length === 0) return null;
  const events = dates.flatMap((d) => h.days.get(d) ?? []);
  const counting: LocalDate[] = [];
  let done = 0;
  let due = 0;
  for (const d of part) {
    if (!isDue(h.versions, d)) continue;
    due += 1;
    if (events.length > 0 && dayState(events, h.id, d) === 'done') {
      done += 1;
      counting.push(d);
    }
  }
  const target = ref.rule === 'times_per_week' ? Math.min(fullWeekTarget(ref), part.length) : due;
  return {
    done,
    target,
    part,
    counting,
    partFrom: part[0]! > week ? part[0]! : null,
    partTo: part[part.length - 1]! < lastDay ? part[part.length - 1]! : null,
  };
}

/**
 * What a habit's rule asks of a whole week: "times a week" its N, set days each of them, daily 7.
 * A week cut short asks for less (`habitWeekFigure`).
 */
export function fullWeekTarget(
  rule: Pick<ScheduleVersion, 'rule' | 'times_per_week' | 'days'>,
): number {
  if (rule.rule === 'times_per_week') return Math.max(1, rule.times_per_week ?? 1);
  if (rule.rule === 'set_days') return (rule.days ?? []).length;
  return 7;
}

/** The most weeks a Consistency goal walks: a start date years back never freezes the page. */
const MAX_WEEKS = 1040;

/**
 * Every move of a goal, oldest first, with the running count.
 * - Total: each day a linked habit is done counts 1 (the day's state is the latest add or remove).
 * - Consistency: each week counts 1 when at least one linked habit reached its weekly target that
 *   week (the part of it the goal can see), judged on its counted ticks only, so a tick made before the link or
 *   outside the goal's dates never helps. Two habits that both hit the week still count 1.
 * Derived on every read, never stored, so back-dated ticks, unticks and schedule edits all move it.
 * Events are indexed by habit and day once, so the cost grows with the history, not its square.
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
  const wanted = new Set(habitIds);
  const eventsOf = new Map<string, CheckinEvent[]>();
  for (const e of ctx.events)
    if (wanted.has(e.habit_id)) {
      const list = eventsOf.get(e.habit_id);
      if (list) list.push(e);
      else eventsOf.set(e.habit_id, [e]);
    }
  const moves: GoalMove[] = [];

  if (goal.type === 'consistency') {
    const firstLink = mine.reduce((a, l) => (l.linked_on < a ? l.linked_on : a), ctx.today);
    let from = window.from && window.from > firstLink ? window.from : firstLink;
    const earliest = addDays(ctx.today, -MAX_WEEKS * 7);
    if (from < earliest) from = earliest;
    const stop = window.to && window.to < ctx.today ? window.to : ctx.today;
    if (from > stop) return [];
    const perHabit = habitIds.map((id) => ({
      id,
      versions: ctx.schedulesOf(id),
      own: mine.filter((l) => l.habit_id === id),
      days: byDate(countedEvents(id, mine, window, eventsOf.get(id) ?? [])),
    }));
    for (
      let week = weekStartOf(from, ctx.weekStart);
      week <= stop;
      week = nextWeek(week, ctx.weekStart)
    ) {
      const dates = weekDates(week, ctx.weekStart);
      let best: GoalMove | null = null;
      for (const h of perHabit) {
        if (!dates.some((d) => h.days.has(d))) continue;
        const f = habitWeekFigure(h, cut(goal), week, ctx);
        if (!f || f.target <= 0 || f.done < f.target) continue;
        const hitDay = f.counting[f.target - 1]!;
        const { done, target } = f;
        if (!best || hitDay < best.date)
          best = {
            date: hitDay,
            habit_id: h.id,
            total: 0,
            loggedOn: loggedLater(latestAdd(h.days.get(hitDay) ?? []), hitDay),
            week,
            weekDone: done,
            weekTarget: target,
            partFrom: f.partFrom,
            partTo: f.partTo,
          };
      }
      if (best) moves.push({ ...best, total: moves.length + 1 });
    }
    return moves;
  }

  // Total (and anything else that counts ticks one by one).
  const days: { date: LocalDate; habit_id: string; loggedOn: LocalDate | null }[] = [];
  for (const id of habitIds) {
    for (const [date, events] of byDate(countedEvents(id, mine, window, eventsOf.get(id) ?? []))) {
      if (dayState(events, id, date) !== 'done') continue;
      days.push({ date, habit_id: id, loggedOn: loggedLater(latestAdd(events), date) });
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
    partFrom: null,
    partTo: null,
  }));
}

/** A habit's figure for one week of a Consistency goal, cut short like its moves (Fed by, the tick toast). */
export function goalWeekFigure(
  goal: GoalLike,
  links: readonly LinkLike[],
  habit: { id: string; versions: readonly ScheduleVersion[]; events: readonly CheckinEvent[] },
  week: LocalDate,
  ctx: Pick<GoalContext, 'today' | 'weekStart'>,
) {
  const own = links.filter(
    (l) => l.goal_id === goal.id && l.habit_id === habit.id && !l.deleted_at,
  );
  if (own.length === 0) return null;
  const days = byDate(countedEvents(habit.id, own, goalWindow(goal), habit.events));
  const f = habitWeekFigure(
    { id: habit.id, versions: habit.versions, own, days },
    cut(goal),
    week,
    ctx,
  );
  return f && { ...f, endCut: f.partTo !== null && f.partTo === goal.ends_on };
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
export function weeksLeft(goal: Pick<GoalLike, 'ends_on'>, today: LocalDate): number | null {
  if (!goal.ends_on) return null;
  return Math.max(0, Math.ceil(daysBetween(today, goal.ends_on) / 7));
}

/** What it takes each week from now on to reach the target by the end date; null with no weeks left or no end. */
export function paceNeeded(
  goal: Pick<GoalLike, 'ends_on' | 'target'>,
  count: number,
  today: LocalDate,
): number | null {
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
 * `key` picks the id on the side being changed. `canClose` limits which links the caller may end:
 * one it couldn't see (a closed or deleted goal, a deleted habit) is left alone.
 */
export function diffLinks(
  existing: readonly LinkLike[],
  wanted: readonly string[],
  key: (l: LinkLike) => string,
  today: LocalDate,
  canClose: (l: LinkLike) => boolean = () => true,
): LinkChange {
  const open = existing.filter((l) => !l.deleted_at && linkCovers(l, today));
  const openKeys = new Set(open.map(key));
  const want = new Set(wanted);
  return {
    add: [...want].filter((k) => !openKeys.has(k)),
    close: open.filter((l) => !want.has(key(l)) && canClose(l)).map((l) => l.id),
  };
}

/** A week's per-week tick counts for the goal's chart, oldest first, ending with the week of `today`. */
export function ticksPerWeek(
  moves: readonly GoalMove[],
  today: LocalDate,
  weekStart: WeekRule,
  weeks = 8,
): { week: LocalDate; count: number }[] {
  const out = Array.from({ length: weeks }, (_, i) => ({
    week: weeksFrom(today, i - (weeks - 1), weekStart),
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
 * Dropped newest first (by day, then by the stamp of the change).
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
    const sa = a.field_hlc.status ?? '';
    const sb = b.field_hlc.status ?? '';
    if (sa !== sb) return sa < sb ? 1 : -1;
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
