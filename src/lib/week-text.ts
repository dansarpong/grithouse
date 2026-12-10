import type { WeekRule } from '../core/habits';
import type { IsoWeekday, LocalDate } from '../core/types';

export const DAY_NAMES = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

/** The day weeks start on today: a change that hasn't begun yet is not part of what a screen says. */
export function startDayOf(rule: WeekRule, today: LocalDate): IsoWeekday {
  if (typeof rule === 'number') return rule;
  let day = rule[0]?.[1] ?? 1;
  for (const [from, d] of rule) if (from <= today) day = d;
  return day;
}

export const endDayOf = (rule: WeekRule, today: LocalDate): IsoWeekday => {
  const s = startDayOf(rule, today);
  return (s === 1 ? 7 : s - 1) as IsoWeekday;
};

export const startName = (rule: WeekRule, today: LocalDate): string =>
  DAY_NAMES[startDayOf(rule, today) - 1]!;
export const endName = (rule: WeekRule, today: LocalDate): string =>
  DAY_NAMES[endDayOf(rule, today) - 1]!;
