import { paceNeeded } from './goals';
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
    i.type === 'total' && i.target !== null && i.ends
      ? paceNeeded({ ends_on: i.ends, target: i.target }, i.editing ? i.count : 0, i.today)
      : null;
  return {
    weeks,
    spare:
      i.type === 'consistency' && weeks !== null && i.target !== null ? weeks - i.target : null,
    firstCut,
    lastCut,
    pace,
  };
}
