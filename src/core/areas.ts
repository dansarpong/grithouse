import {
  addDays,
  dayState,
  isDue,
  scheduleInForce,
  weekDates,
  weekStartOf,
  type CheckinEvent,
  type ScheduleVersion,
} from './habits';
import type { Area, IsoWeekday, LocalDate } from './types';

/** Most areas there can be: two rows of four rings. */
export const MAX_AREAS = 8;
/** Longest area name, in characters. */
export const MAX_AREA_NAME = 30;
/** The icons an area can take (P2-AreaStates 01); the first is the default. */
export const AREA_ICONS = [
  'sun',
  'moon',
  'star',
  'book',
  'bulb',
  'pen',
  'target',
  'trophy',
  'coffee',
  'message',
  'home',
  'shield',
] as const;

export interface HabitWeekFigure {
  /** Ticks counted this week. */
  done: number;
  /** What the week asks of the habit; 0 when it asks nothing. */
  target: number;
}

/**
 * What a week asks of one habit, with the days a freeze covered left out (request #145):
 * - Daily and set days: each due day not covered is asked; a tick counts on those days.
 * - Times a week: the target is N (from the rule in force on the week's last day, or on `today`
 *   when the week isn't over) less one for each covered day the habit was due, and never more
 *   than the days it was due and not covered, so a habit that began on Thursday isn't asked for
 *   five of the four days it existed. Every tick of the week counts.
 * A week before the habit's first schedule, or after it's gone, asks nothing.
 */
export function habitWeekFigure(
  versions: readonly ScheduleVersion[],
  events: readonly CheckinEvent[],
  habitId: string,
  date: LocalDate,
  covered: ReadonlySet<LocalDate>,
  weekStart: IsoWeekday = 1,
  today?: LocalDate,
): HabitWeekFigure {
  const days = weekDates(date, weekStart);
  const last = days[6]!;
  const reference = scheduleInForce(versions, today && today < last ? today : last);
  if (!reference) return { done: 0, target: 0 };
  let due = 0;
  let coveredDue = 0;
  let done = 0;
  for (const day of days) {
    if (!isDue(versions, day)) continue;
    if (covered.has(day)) {
      coveredDue += 1;
      continue;
    }
    due += 1;
    if (reference.rule !== 'times_per_week' && dayState(events, habitId, day) === 'done') done += 1;
  }
  if (reference.rule !== 'times_per_week') return { done, target: due };
  for (const day of days) if (dayState(events, habitId, day) === 'done') done += 1;
  const n = Math.max(1, reference.times_per_week ?? 1);
  return { done, target: Math.max(0, Math.min(n - coveredDue, due)) };
}

/**
 * An area's score for a week: the mean of each habit's ticks over its target, each capped at its
 * target, as a whole percent. Habits that ask nothing leave the mean; with none left there is
 * nothing to score and the score is null ("–"). Derived on every read, never stored.
 */
export function areaScore(figures: readonly HabitWeekFigure[]): number | null {
  const asked = figures.filter((f) => f.target > 0);
  if (asked.length === 0) return null;
  const mean =
    asked.reduce((sum, f) => sum + Math.min(f.done, f.target) / f.target, 0) / asked.length;
  return Math.round(mean * 100);
}

/** The areas in the order of their rings. */
export function sortAreas<T extends Pick<Area, 'sort_order' | 'id'>>(areas: readonly T[]): T[] {
  return [...areas].sort((a, b) => a.sort_order - b.sort_order || (a.id < b.id ? -1 : 1));
}

/** The names `name` clashes with, ignoring case and outer spaces (request #148). */
export function nameTaken(
  areas: readonly Pick<Area, 'id' | 'name'>[],
  name: string,
  exceptId: string | null = null,
): boolean {
  const key = name.trim().toLowerCase();
  return areas.some((a) => a.id !== exceptId && a.name.trim().toLowerCase() === key);
}

export type AreaNameError = 'empty' | 'taken' | null;

export function areaNameError(
  areas: readonly Pick<Area, 'id' | 'name'>[],
  name: string,
  exceptId: string | null = null,
): AreaNameError {
  if (name.trim() === '') return 'empty';
  return nameTaken(areas, name, exceptId) ? 'taken' : null;
}

/**
 * The name a restored area takes when a live one has it: the first free "<Name> 2", "<Name> 3"...,
 * with the name cut so the whole stays within 30 characters (request #162).
 */
export function restoredName(live: readonly Pick<Area, 'id' | 'name'>[], name: string): string {
  if (!nameTaken(live, name)) return name;
  for (let n = 2; ; n++) {
    const suffix = ` ${n}`;
    const head = [...name.trim()]
      .slice(0, MAX_AREA_NAME - suffix.length)
      .join('')
      .trimEnd();
    const next = `${head}${suffix}`;
    if (!nameTaken(live, next)) return next;
  }
}

/** The sort order for a new area: after the last. */
export function nextAreaOrder(areas: readonly Pick<Area, 'sort_order'>[]): number {
  return areas.reduce((max, a) => Math.max(max, a.sort_order), 0) + 1;
}

/**
 * The sort order of a row moved one place: the midpoint between its new neighbours, so only
 * the moved row is written (null when it can't move that way).
 */
export function movedOrder(
  ordered: readonly Pick<Area, 'sort_order'>[],
  index: number,
  by: -1 | 1,
): number | null {
  const to = index + by;
  if (to < 0 || to >= ordered.length) return null;
  const a = ordered[to]!.sort_order;
  const b = ordered[to + by]?.sort_order;
  if (b === undefined) return by === 1 ? a + 1 : a - 1;
  return (a + b) / 2;
}

/** The first day of the week `weeksBack` weeks before the one holding `today`. */
export function weekBack(
  today: LocalDate,
  weeksBack: number,
  weekStart: IsoWeekday = 1,
): LocalDate {
  return addDays(weekStartOf(today, weekStart), -7 * weeksBack);
}
