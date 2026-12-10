import type { WeekRule } from '../core/habits';
import type { IsoWeekday } from '../core/types';

export const DAY_NAMES = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

/** The day weeks start on as the latest chosen: the one a screen says weeks "reset" on. */
export function startDayOf(rule: WeekRule): IsoWeekday {
  return typeof rule === 'number' ? rule : (rule[rule.length - 1]?.[1] ?? 1);
}

export const endDayOf = (rule: WeekRule): IsoWeekday => {
  const s = startDayOf(rule);
  return (s === 1 ? 7 : s - 1) as IsoWeekday;
};

export const startName = (rule: WeekRule): string => DAY_NAMES[startDayOf(rule) - 1]!;
export const endName = (rule: WeekRule): string => DAY_NAMES[endDayOf(rule) - 1]!;
