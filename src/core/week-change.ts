import { addDays, daysBetween, weekdayOf, weekEnd, weekStartOf, type WeekRule } from './habits';
import { WEEK_STARTS_EPOCH, type WeekStartEntry, type WeekStarts } from './prefs';
import type { IsoWeekday, LocalDate } from './types';

export interface WeekChange {
  /** The first day of the new weeks. */
  from: LocalDate;
  /** The list to store: history, then the new entry. */
  list: WeekStarts;
  /** The last day of the week in progress once it is saved. */
  endsOn: LocalDate;
  /** The week in progress ends before it would have. */
  short: boolean;
  /** Days between the end of the week in progress and `from`: they make one short week on their own. */
  gap: number;
}

/** The week rule as of `today`: entries that begin later are pending and not part of it. */
function inForce(list: WeekStarts, columnDay: IsoWeekday, today: LocalDate): WeekStarts {
  const past = list.filter(([from]) => from <= today);
  return past.length ? past : [[WEEK_STARTS_EPOCH, columnDay]];
}

/** The day weeks start on today. */
export function currentStartDay(
  list: WeekStarts,
  columnDay: IsoWeekday,
  today: LocalDate,
): IsoWeekday {
  const rule = inForce(list, columnDay, today);
  return weekdayOf(weekStartOf(today, rule));
}

/**
 * Choosing `day` as the week start: it begins on the first such day after `today`, and the week in
 * progress ends the day before. Null when `day` is what weeks start on today (nothing changes).
 * An earlier pending change is replaced; entries that have begun stay as history.
 */
export function changeWeekStart(
  list: WeekStarts,
  columnDay: IsoWeekday,
  today: LocalDate,
  day: IsoWeekday,
): WeekChange | null {
  const base = inForce(list, columnDay, today);
  if (currentStartDay(list, columnDay, today) === day) return null;
  let from = addDays(today, 1);
  while (weekdayOf(from) !== day) from = addDays(from, 1);
  const last = base[base.length - 1]!;
  const next: WeekStartEntry[] = last[1] === day ? [...base] : [...base, [from, day]];
  const rule: WeekRule = next;
  return {
    from,
    list: next,
    endsOn: weekEnd(today, rule),
    short: weekEnd(today, rule) < weekEnd(today, base),
    gap: daysBetween(weekEnd(today, rule), from) - 1,
  };
}
