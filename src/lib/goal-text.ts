import type { Goal } from '../core';

/** "19/48" or "5/12 wks": a goal's count as it reads on a goal line and the toast. */
export function countText(goal: Pick<Goal, 'type' | 'target'>, count: number): string {
  return `${count}/${goal.target}${goal.type === 'consistency' ? ` ${wks(goal.target)}` : ''}`;
}

export interface GoalChange {
  goal: Pick<Goal, 'id' | 'name' | 'type' | 'target'>;
  before: number;
  after: number;
  /** The ticked day falls inside the goal's dates and a link in force that day. */
  counts: boolean;
  /** Consistency: the goal had a counted week for the ticked day's week before, and has one now. */
  weekBefore?: boolean;
  weekAfter?: boolean;
  /** Consistency: the goal's view of the ticked week (ticks it counts against its target); null when no day is left in it. */
  weekGoal?: { done: number; target: number; endCut?: boolean } | null;
}

export interface TickEffect {
  title: string;
  line: string;
  /** Goals this tick moved: their bars show in signal until the toast closes. */
  hot: string[];
}

/**
 * The toast after a tick (request #44). `week.hit` is the tick that reaches the habit's weekly
 * target; whether a Consistency goal counts the week is the goal's own (`weekBefore`/`weekAfter`). `changes` is every open goal the habit feeds, linked first
 * first; `weekday` is set for a back-dated tick.
 */
export function tickEffect(
  name: string,
  week: { done: number; target: number; hit: boolean },
  changes: readonly GoalChange[],
  weekday?: string,
): TickEffect {
  const moved = changes.filter((c) => c.after > c.before);
  const hot = moved.map((c) => c.goal.id);
  const reached = moved.some((c) => c.before < c.goal.target && c.after >= c.goal.target);
  const title = reached
    ? 'Target reached'
    : week.hit
      ? 'Weekly target hit'
      : `${name} done${weekday ? ` for ${weekday}` : ''}`;
  const shown = changes.find((c) => c.counts && (c.goal.type !== 'streak' || c.after > c.before));
  if (shown?.goal.type === 'streak' || shown?.goal.type === 'mixed') {
    const { goal, before, after } = shown;
    const run = goal.type === 'streak';
    const gain = after - before;
    return {
      title: run
        ? `Day ${after} in a row → ${goal.name} · ${after}/${goal.target}`
        : `${gain > 0 ? `+${gain}% ` : ''}→ ${goal.name} · ${after}%`,
      line: '',
      hot,
    };
  }
  if (!shown) {
    return {
      title,
      line: changes.length
        ? `${week.done} of ${week.target} this week`
        : 'Not counting towards a goal yet',
      hot,
    };
  }
  const { goal } = shown;
  const count = countText(goal, shown.after);
  let line: string;
  if (goal.type === 'total') {
    line =
      shown.after > shown.before
        ? `+${shown.after - shown.before} → ${goal.name} · ${count}`
        : `${goal.name} · ${count}`;
  } else if (shown.after > shown.before) {
    line = `${week.hit ? name : `+${shown.after - shown.before}`} → ${goal.name} · ${count}`;
  } else if (shown.weekAfter && shown.weekBefore) {
    line = `${goal.name} · this week already counts · ${count}`;
  } else {
    const wg = shown.weekGoal;
    line =
      wg && wg.target <= 0 && wg.endCut
        ? `No due day before it ends → ${goal.name}`
        : wg === null || (wg && wg.target <= 0)
          ? `Counts from next week → ${goal.name}`
          : `${wg ? wg.done : week.done} of ${wg ? wg.target : week.target} this week → ${goal.name}`;
  }
  const more = moved.filter((c) => c !== shown).length;
  if (more) line += ` · and ${more} more`;
  return { title, line, hot };
}

const one = (n: number) => n === 1;

/** "tick" / "ticks" / "week" / "weeks": our own words agree with the number; a typed unit stays as typed. */
export function unitText(goal: Pick<Goal, 'type' | 'unit'>, n: number): string {
  if (goal.type === 'consistency') return one(n) ? 'week' : 'weeks';
  return goal.unit?.trim() || (one(n) ? 'tick' : 'ticks');
}

/** "1 week" / "5 weeks". */
export const weeksText = (n: number) => `${n} ${one(n) ? 'week' : 'weeks'}`;

const wks = (target: number) => (one(target) ? 'wk' : 'wks');
