import { dayTotal, type AmountEvent } from './amount';
import { sameUnit } from './amount-input';
import {
  byDate,
  countedEvents,
  goalWindow,
  linkCovers,
  stampDate,
  type GoalLike,
  type LinkLike,
} from './goals';
import {
  addDays,
  dayState,
  daysBetween,
  isDueUnder,
  scheduleInForce,
  type CheckinEvent,
  type ScheduleVersion,
} from './habits';
import { parseHlc } from './hlc';
import type { Goal, GoalType, Habit, LocalDate, Project, Task } from './types';
import type { GoalProgress } from './goals';

/** Amount, Run and Mixed goals (M11). Imported by path: only code that loads on demand uses it. */

/** The most days a Run goal walks, so a start date years back never freezes the page. */
const MAX_RUN_DAYS = 3650;

export interface AmountHabit {
  /** The habit's unit now, and the day it last changed (null: never since it was made). */
  unit: string | null;
  unitChangedOn: LocalDate | null;
  /** An amount habit; a yes/no habit never feeds an Amount goal. */
  amount: boolean;
}

export interface TypedContext {
  today: LocalDate;
  habit: (id: string) => AmountHabit | undefined;
  schedulesOf: (habitId: string) => readonly ScheduleVersion[];
  /** Every check-in of the linked habits as logged (an amount habit's entries carry their value). */
  raw: readonly AmountEvent[];
  /** The same days as yes/no ticks (`tickEvents`): what a Run and a Mixed goal read. */
  ticks: readonly CheckinEvent[];
  /** Days a freeze covers. */
  covered: ReadonlySet<LocalDate>;
}

const stampDay = (stamp: string): LocalDate | null => {
  try {
    const d = new Date(parseHlc(stamp).physical);
    const p = (n: number, w = 2) => String(n).padStart(w, '0');
    return `${p(d.getFullYear(), 4)}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  } catch {
    return null;
  }
};

const mineOf = (goal: Pick<GoalLike, 'id'>, links: readonly LinkLike[]) =>
  links.filter((l) => l.goal_id === goal.id && !l.deleted_at);

/** The first day any link covers, or null with none. */
const firstLinked = (links: readonly LinkLike[]): LocalDate | null =>
  links.reduce<LocalDate | null>((a, l) => (a === null || l.linked_on < a ? l.linked_on : a), null);

// ---------- Amount ----------

export interface AmountMove {
  date: LocalDate;
  habit_id: string;
  /** What the day netted for this goal (adds minus removes). */
  amount: number;
  /** The goal's count once this move is in. */
  total: number;
  /** Logged on a later day than it is for: the day it was logged. */
  loggedOn: LocalDate | null;
}

/** Whether a habit counts for an Amount goal on a day: an amount habit in the goal's unit then. */
export function countsInUnit(
  goalUnit: string | null,
  habit: AmountHabit | undefined,
  date: LocalDate,
): boolean {
  if (!habit?.amount) return false;
  if (sameUnit(goalUnit, habit.unit)) return true;
  // A unit changed later stops counting from the day of the change; what came before stays.
  return habit.unitChangedOn !== null && date < habit.unitChangedOn;
}

/**
 * Every day an Amount goal moved, oldest first: each linked amount habit's net total of the day
 * (adds minus removes) while a link covered it and the goal's dates allowed it, and only in the
 * goal's unit. A day that nets 0 is not listed.
 */
export function amountMoves(
  goal: GoalLike & { unit: string | null },
  links: readonly LinkLike[],
  ctx: Pick<TypedContext, 'habit' | 'raw'>,
): AmountMove[] {
  const mine = mineOf(goal, links);
  const window = goalWindow(goal);
  const rows: { date: LocalDate; habit_id: string; amount: number; loggedOn: LocalDate | null }[] =
    [];
  for (const id of new Set(mine.map((l) => l.habit_id))) {
    const habit = ctx.habit(id);
    if (!habit?.amount) continue;
    const mineRaw = ctx.raw.filter((e) => e.habit_id === id);
    const counted = countedEvents(id, mine, window, mineRaw) as AmountEvent[];
    for (const [date, list] of byDate(counted)) {
      if (!countsInUnit(goal.unit, habit, date)) continue;
      const amount = dayTotal(list as AmountEvent[], id, date);
      if (amount <= 0) continue;
      let latest: CheckinEvent | undefined;
      for (const e of list)
        if (e.action === 'add' && (!latest || e.created_hlc > latest.created_hlc)) latest = e;
      const at = latest ? stampDay(latest.created_hlc) : null;
      rows.push({ date, habit_id: id, amount, loggedOn: at && at > date ? at : null });
    }
  }
  rows.sort((a, b) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : a.habit_id < b.habit_id ? -1 : 1,
  );
  let total = 0;
  return rows.map((r) => ({ ...r, total: (total += r.amount) }));
}

// ---------- Run ----------

export type RunDayKind = 'kept' | 'missed' | 'none' | 'covered' | 'today';

export interface RunDay {
  date: LocalDate;
  kind: RunDayKind;
}

export interface RunState {
  /** The longest run inside the goal's dates, in days: the goal's count. */
  longest: number;
  /** The run going now (today counts once every due habit is done). */
  current: number;
  /** The last day that asked something wasn't kept: the run starts again at the next due day. */
  restarting: boolean;
  /** Each day the longest run grew, with its new length. */
  moves: { date: LocalDate; longest: number }[];
  /** Day by day from the first counted day to the last, oldest first. */
  days: RunDay[];
}

/**
 * A Run goal, derived day by day. A day joins the run when every linked habit that was due that day
 * was done; a day with nothing due is skipped; a freeze bridges a day without adding to it. Only daily
 * and set-days habits can make a run (a times-a-week habit is never due on a particular day). Each
 * habit asks only on the days a link covers, so the run counts from the later of the goal's start
 * and each link's date. Today isn't a miss until it's over.
 */
export function runState(
  goal: GoalLike,
  links: readonly LinkLike[],
  ctx: Pick<TypedContext, 'today' | 'schedulesOf' | 'ticks' | 'covered'>,
): RunState {
  const out: RunState = { longest: 0, current: 0, restarting: false, moves: [], days: [] };
  const mine = mineOf(goal, links);
  const first = firstLinked(mine);
  if (first === null) return out;
  const window = goalWindow(goal);
  let from = window.from && window.from > first ? window.from : first;
  const stop = window.to && window.to < ctx.today ? window.to : ctx.today;
  const earliest = addDays(ctx.today, -MAX_RUN_DAYS);
  if (from < earliest) from = earliest;
  if (from > stop) return out;
  const habits = [...new Set(mine.map((l) => l.habit_id))];
  const ticksOf = new Map<string, CheckinEvent[]>();
  for (const e of ctx.ticks)
    if (habits.includes(e.habit_id)) {
      const list = ticksOf.get(e.habit_id);
      if (list) list.push(e);
      else ticksOf.set(e.habit_id, [e]);
    }
  const versions = new Map(habits.map((id) => [id, ctx.schedulesOf(id)]));
  const days = daysBetween(from, stop) + 1;
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i);
    const asked = habits.filter((id) => {
      if (!mine.some((l) => l.habit_id === id && linkCovers(l, date))) return false;
      const rule = scheduleInForce(versions.get(id)!, date);
      return !!rule && rule.rule !== 'times_per_week' && isDueUnder(rule, date);
    });
    let kind: RunDayKind;
    if (asked.length === 0) kind = 'none';
    else if (asked.every((id) => dayState(ticksOf.get(id) ?? [], id, date) === 'done')) {
      kind = 'kept';
      out.current += 1;
      out.restarting = false;
      if (out.current > out.longest) {
        out.longest = out.current;
        out.moves.push({ date, longest: out.longest });
      }
    } else if (date === ctx.today) kind = 'today';
    else if (ctx.covered.has(date)) kind = 'covered';
    else {
      kind = 'missed';
      out.current = 0;
      out.restarting = true;
    }
    out.days.push({ date, kind });
  }
  return out;
}

// ---------- Mixed ----------

export interface MixedProject {
  id: string;
  /** Its tasks, live ones only. */
  tasks: readonly { id: string; status: 'open' | 'done'; completed_on: LocalDate | null }[];
  /** A finished project counts 100% whatever its tasks say. */
  finished?: boolean;
  /** Deleted: listed but not counted, the other weights rescale. */
  deleted?: boolean;
  /** Archived: listed and counted by its tasks like any other. */
  archived?: boolean;
}

type MixedContext = Pick<TypedContext, 'schedulesOf' | 'ticks'> & {
  /** Absent for a habit that is deleted or purged. */
  habit?: TypedContext['habit'];
  /** The day an archived habit stopped counting. */
  archivedOn?: (habitId: string) => LocalDate | null;
};

const habitGone = (ctx: MixedContext, id: string) => !!ctx.habit && !ctx.habit(id);

export interface MixedItem {
  kind: 'habit' | 'project';
  id: string;
  /** The weight as set (1 when the goal has none: equal). */
  weight: number;
  done: number;
  total: number;
  /** 0 to 1. */
  share: number;
  /** A deleted item isn't counted; an archived habit counts up to `upTo`. */
  state: 'live' | 'archived' | 'deleted';
  upTo: LocalDate | null;
}

export interface MixedState {
  /** Whole percent, 0 to 100. */
  pct: number;
  items: MixedItem[];
  /** Every item's weight with the equal default filled in, for the rescaling. */
  weightTotal: number;
}

export const weightOf = (weights: Readonly<Record<string, number>>, id: string): number =>
  weights[id] ?? 1;

interface MixedGoal extends GoalLike {
  weights: Readonly<Record<string, number>>;
}

/** A habit's due days from the goal's start (or its first link) to the end, and how many were done by `asOf`. */
function habitDays(
  goal: MixedGoal,
  mine: readonly LinkLike[],
  habitId: string,
  ctx: MixedContext,
): { due: LocalDate[]; done: LocalDate[]; upTo: LocalDate | null } {
  const links = mine.filter((l) => l.habit_id === habitId);
  const first = firstLinked(links);
  const upTo = ctx.archivedOn?.(habitId) ?? null;
  if (first === null || !goal.ends_on) return { due: [], done: [], upTo };
  const from = goal.starts_on && goal.starts_on > first ? goal.starts_on : first;
  const versions = ctx.schedulesOf(habitId);
  const events = ctx.ticks.filter((e) => e.habit_id === habitId);
  const stop = daysBetween(from, upTo && upTo < goal.ends_on ? upTo : goal.ends_on);
  const due: LocalDate[] = [];
  const done: LocalDate[] = [];
  for (let i = 0; i <= Math.min(stop, MAX_RUN_DAYS); i++) {
    const date = addDays(from, i);
    if (!links.some((l) => linkCovers(l, date))) continue;
    if (!isDueUnder(scheduleInForce(versions, date), date)) continue;
    due.push(date);
    if (dayState(events, habitId, date) === 'done') done.push(date);
  }
  return { due, done, upTo };
}

/**
 * A Mixed goal: the weighted mean of its items' shares, the weights rescaled to 100, always out of 100%.
 * A habit's share is its done days over all its due days from the start (or its first link) to the end
 * date; a project's is its tasks done over its tasks, whenever they were done.
 */
export function mixedState(
  goal: MixedGoal,
  links: readonly LinkLike[],
  projects: readonly MixedProject[],
  ctx: MixedContext,
): MixedState {
  const mine = mineOf(goal, links);
  const items: MixedItem[] = [];
  for (const p of projects) {
    const done = p.tasks.filter((t) => t.status === 'done').length;
    items.push({
      kind: 'project',
      id: p.id,
      weight: weightOf(goal.weights, p.id),
      done,
      total: p.tasks.length,
      share: p.finished ? 1 : p.tasks.length ? done / p.tasks.length : 0,
      state: p.deleted ? 'deleted' : p.archived ? 'archived' : 'live',
      upTo: null,
    });
  }
  for (const id of new Set(mine.map((l) => l.habit_id))) {
    const { due, done, upTo } = habitDays(goal, mine, id, ctx);
    items.push({
      kind: 'habit',
      id,
      weight: weightOf(goal.weights, id),
      done: done.length,
      total: due.length,
      share: due.length ? done.length / due.length : 0,
      state: habitGone(ctx, id) ? 'deleted' : upTo ? 'archived' : 'live',
      upTo,
    });
  }
  const counted = items.filter((i) => i.state !== 'deleted');
  const weightTotal = counted.reduce((s, i) => s + i.weight, 0);
  const pct =
    weightTotal > 0
      ? Math.round((counted.reduce((s, i) => s + i.weight * i.share, 0) / weightTotal) * 100)
      : 0;
  return { pct, items, weightTotal };
}

export interface MixedMove {
  date: LocalDate;
  kind: 'task' | 'habit';
  /** The habit or the task's project, and the task's id. */
  id: string;
  /** The goal's percent once this is in. */
  pct: number;
}

/**
 * What moved a Mixed goal, oldest first: each task done and each habit day done, with the percent
 * after it. A move that leaves the rounded percent where it was isn't listed.
 */
export function mixedMoves(
  goal: MixedGoal,
  links: readonly LinkLike[],
  projects: readonly (MixedProject & {
    tasks: readonly { id: string; status: 'open' | 'done'; completed_on: LocalDate | null }[];
  })[],
  ctx: MixedContext,
): MixedMove[] {
  const mine = mineOf(goal, links);
  const habits = [...new Set(mine.map((l) => l.habit_id))]
    .filter((id) => !habitGone(ctx, id))
    .map((id) => ({
      id,
      ...habitDays(goal, mine, id, ctx),
      w: weightOf(goal.weights, id),
    }));
  const projs = projects
    .filter((p) => !p.deleted)
    .map((p) => ({ p, w: weightOf(goal.weights, p.id) }));
  const events: { date: LocalDate; kind: 'task' | 'habit'; id: string; ref: string }[] = [];
  for (const h of habits)
    for (const d of h.done) events.push({ date: d, kind: 'habit', id: h.id, ref: h.id });
  for (const { p } of projs)
    for (const t of p.tasks)
      if (t.status === 'done' && t.completed_on)
        events.push({ date: t.completed_on, kind: 'task', id: t.id, ref: p.id });
  events.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1));
  const weightTotal = habits.reduce((s, h) => s + h.w, 0) + projs.reduce((s, x) => s + x.w, 0);
  if (weightTotal <= 0) return [];
  const doneHabit = new Map<string, number>();
  const doneTask = new Map<string, number>();
  const pctNow = () => {
    let sum = 0;
    for (const h of habits)
      sum += h.w * (h.due.length ? (doneHabit.get(h.id) ?? 0) / h.due.length : 0);
    for (const { p, w } of projs)
      sum += w * (p.finished ? 1 : p.tasks.length ? (doneTask.get(p.id) ?? 0) / p.tasks.length : 0);
    return Math.round((sum / weightTotal) * 100);
  };
  const out: MixedMove[] = [];
  let last = 0;
  for (const e of events) {
    const m = e.kind === 'habit' ? doneHabit : doneTask;
    m.set(e.ref, (m.get(e.ref) ?? 0) + 1);
    const pct = pctNow();
    if (pct !== last) out.push({ date: e.date, kind: e.kind, id: e.id, pct });
    last = pct;
  }
  return out;
}

// ---------- the editor's rules ----------

export const MAX_WEIGHT = 100;

export type WeightError = 'whole' | 'zero' | null;

/** The error in a list of typed weights ("Use a whole number from 0 to 100", "At least one above 0"). */
export function weightsError(texts: readonly string[]): WeightError {
  let any = false;
  for (const t of texts) {
    const s = t.trim();
    if (!/^\d+$/.test(s) || Number(s) > MAX_WEIGHT) return 'whole';
    if (Number(s) > 0) any = true;
  }
  return any ? null : 'zero';
}

/** Whether a Run target fits the goal's dates (both set): its days can't exceed them. */
export function runFitsDates(
  target: number,
  starts: LocalDate | null,
  ends: LocalDate | null,
): { fits: boolean; days: number } {
  if (!starts || !ends) return { fits: true, days: 0 };
  const days = daysBetween(starts, ends) + 1;
  return { fits: target <= days, days };
}

// ---------- every goal of the new types ----------

export interface TypedFigure {
  progress: GoalProgress;
  /** The count as a goal line reads it: "620/1,000 min", "12/30 days", "44%". */
  text: string;
  amount?: AmountMove[];
  run?: RunState;
  mixed?: MixedState;
  mixedMoves?: MixedMove[];
}

const grouped = (n: number) => n.toLocaleString('en');

const counted = (count: number, target: number): GoalProgress => ({
  count,
  target,
  pct: target > 0 ? Math.min(100, Math.round((count / target) * 100)) : 0,
  reached: target > 0 && count >= target,
});

export interface TypedInput {
  goals: readonly Goal[];
  links: readonly LinkLike[];
  habits: readonly Pick<Habit, 'id' | 'unit' | 'kind' | 'field_hlc' | 'archived'>[];
  schedulesOf: TypedContext['schedulesOf'];
  raw: TypedContext['raw'];
  ticks: TypedContext['ticks'];
  covered: TypedContext['covered'];
  today: LocalDate;
  /** Live and deleted projects, and every live task: a Mixed goal counts the projects whose Goal is it. */
  projects: readonly Pick<Project, 'id' | 'goal_id' | 'status'>[];
  deletedProjects: readonly Pick<Project, 'id' | 'goal_id'>[];
  tasks: readonly Pick<Task, 'id' | 'project_id' | 'status' | 'completed_on' | 'deleted_at'>[];
}

/** The figures of every Amount, Run and Mixed goal. Derived on every read, never stored. */
export function typedFigures(input: TypedInput): Record<string, TypedFigure> {
  const out: Record<string, TypedFigure> = {};
  const ctx: TypedContext = {
    today: input.today,
    habit: (id) => {
      const h = input.habits.find((x) => x.id === id);
      return (
        h && {
          unit: h.unit,
          unitChangedOn: stampDate(h.field_hlc.unit),
          amount: h.kind === 'quantity',
        }
      );
    },
    schedulesOf: input.schedulesOf,
    raw: input.raw,
    ticks: input.ticks,
    covered: input.covered,
  };
  for (const g of input.goals as (Goal & { type: GoalType })[]) {
    if (g.type === 'amount') {
      const moves = amountMoves(g, input.links, ctx);
      const count = moves.length ? moves[moves.length - 1]!.total : 0;
      out[g.id] = {
        progress: counted(count, g.target),
        text: `${grouped(count)}/${grouped(g.target)} ${g.unit ?? ''}`.trim(),
        amount: moves,
      };
    } else if (g.type === 'streak') {
      const run = runState(g, input.links, ctx);
      out[g.id] = {
        progress: counted(run.longest, g.target),
        text: `${grouped(run.longest)}/${grouped(g.target)} days`,
        run,
      };
    } else if (g.type === 'mixed') {
      const archivedOn = (id: string) => {
        const h = input.habits.find((x) => x.id === id);
        return h?.archived ? stampDate(h.field_hlc.archived) : null;
      };
      const projects: MixedProject[] = [
        ...input.projects
          .filter((p) => p.goal_id === g.id)
          .map((p) => ({
            id: p.id,
            finished: p.status === 'done',
            archived: p.status === 'archived',
            tasks: input.tasks.filter((t) => !t.deleted_at && t.project_id === p.id),
          })),
        ...input.deletedProjects
          .filter((p) => p.goal_id === g.id)
          .map((p) => ({ id: p.id, deleted: true, tasks: [] })),
      ];
      const mix = { ...ctx, archivedOn };
      const mixed = mixedState(g, input.links, projects, mix);
      out[g.id] = {
        progress: counted(mixed.pct, 100),
        text: `${mixed.pct}%`,
        mixed,
        mixedMoves: mixedMoves(g, input.links, projects, mix),
      };
    }
  }
  return out;
}

/** 100 shared out as whole numbers, the spare points going to the first items: 34, 33, 33. */
export function equalWeights(n: number): number[] {
  const count = Math.max(n, 1);
  return Array.from(
    { length: count },
    (_, at) => Math.floor(100 / count) + (at < 100 % count ? 1 : 0),
  );
}
