import { paceNeeded, weeksLeft } from './goals';
import { daysBetween, weekDates, weekStartOf } from './habits';
import type { GoalType, IsoWeekday, LocalDate } from './types';

export interface GuideInput {
  type: Extract<GoalType, 'total' | 'consistency'>;
  /** The typed target once it is a valid whole number; null while it isn't. */
  target: number | null;
  /** A date only when it is a real, in-range day; null when empty or half-typed. */
  starts: LocalDate | null;
  ends: LocalDate | null;
  today: LocalDate;
  weekStart: IsoWeekday;
  /** Editing a goal that may already have counted. */
  editing: boolean;
  /** What the goal has counted so far (editing). */
  count: number;
  /** A date field holds something half-typed or out of range: the dates and the Aim are left out. */
  datesBad?: boolean;
}

export interface GuideFacts {
  /** Weeks the dates touch, cut-short ones included; null unless both dates are set and in order. */
  weeks: number | null;
  /** Weeks to spare: the weeks touched minus the target; negative when the dates hold fewer. */
  spare: number | null;
  /** The start date falls inside a week, which then asks only for the days left in it. */
  firstCut: LocalDate | null;
  /** The end date falls inside a week, which then asks only for the days up to it. */
  lastCut: LocalDate | null;
  /** Total: what it takes each week from now on to reach the target by the end date. */
  pace: number | null;
  /** The end date is before today: nothing more will count. */
  passed: boolean;
  /** Editing, and what has counted already is at or over the target. */
  reached: boolean;
  /** Consistency with an end date and no start: weeks from this week to the end date. */
  weeksFromNow: number | null;
  /** Consistency, editing something that has counted, no start: weeks left to the end date and what is spare. */
  left: { weeks: number; spare: number } | null;
}

/** The weeks, Monday to Sunday by default, that `from` to `to` touch, both ends included. */
export function weeksTouched(from: LocalDate, to: LocalDate, weekStart: IsoWeekday = 1): number {
  if (to < from) return 0;
  return Math.floor(daysBetween(weekStartOf(from, weekStart), weekStartOf(to, weekStart)) / 7) + 1;
}

/**
 * What the goal editor's "This goal" sentence rests on. The week and cut rules are the ones
 * `goalMoves` counts with: a goal's own dates cut the first and last week short, and the "times a
 * week" cap is never pro-rated by this sentence.
 */
export function guideFacts(i: GuideInput): GuideFacts {
  const ordered = i.starts && i.ends ? i.starts <= i.ends : true;
  const weeks = i.starts && i.ends && ordered ? weeksTouched(i.starts, i.ends, i.weekStart) : null;
  const firstCut = i.starts && weekStartOf(i.starts, i.weekStart) !== i.starts ? i.starts : null;
  const lastCut = i.ends && weekDates(i.ends, i.weekStart)[6] !== i.ends ? i.ends : null;
  const pace =
    i.type === 'total' && i.target !== null && i.ends && ordered
      ? paceNeeded(
          { ends_on: i.ends, target: i.target },
          i.editing ? i.count : 0,
          i.starts && i.starts > i.today ? i.starts : i.today,
        )
      : null;
  const cons = i.type === 'consistency';
  const fromNow = cons && !i.starts && i.ends && i.ends >= i.today ? i.ends : null;
  const weeksFromNow = fromNow ? weeksTouched(i.today, fromNow, i.weekStart) : null;
  const toGo = i.target === null ? null : i.target - i.count;
  const wl = fromNow ? weeksLeft({ ends_on: fromNow }, i.today) : null;
  const counted = i.editing && i.count > 0;
  return {
    weeks,
    spare: cons && weeks !== null && i.target !== null ? weeks - i.target : null,
    firstCut,
    lastCut,
    pace,
    passed: !!i.ends && i.ends < i.today,
    reached: i.editing && i.target !== null && i.count >= i.target,
    weeksFromNow,
    left:
      counted && wl !== null && toGo !== null && toGo > 0 ? { weeks: wl, spare: wl - toGo } : null,
  };
}
