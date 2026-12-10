import {
  localDateOf,
  parseHlc,
  weekDates,
  weekEnd,
  type Area,
  type Habit,
  type LocalDate,
} from '../core';
import { areaScore, habitWeekFigure, weekBack, type HabitWeekFigure } from '../core/areas';
import type { CheckinEvent, ScheduleVersion, WeekRule } from '../core';
import { archivedOn } from './archived';

export interface AreaSources {
  habits: readonly Habit[];
  schedulesOf: (habitId: string) => ScheduleVersion[];
  checkins: readonly CheckinEvent[];
  covered: ReadonlySet<LocalDate>;
  weekStart: WeekRule;
  today: LocalDate;
}

export interface HabitFigure extends HabitWeekFigure {
  habit: Habit;
}

/**
 * The habits counted in the area for the week starting `start`: live ones, and for a week that is
 * over also those archived inside or after it, so a past square keeps the score it had.
 */
function counted(area: Area, src: AreaSources, start: LocalDate): Habit[] {
  const current = start === weekBack(src.today, 0, src.weekStart);
  return src.habits.filter((h) => {
    if (h.area_id !== area.id) return false;
    if (!h.archived) return true;
    if (current) return false;
    const on = archivedOn(h);
    return on === null || on >= start;
  });
}

export function weekFigures(area: Area, src: AreaSources, start: LocalDate): HabitFigure[] {
  return counted(area, src, start).map((habit) => ({
    habit,
    ...habitWeekFigure(
      src.schedulesOf(habit.id),
      src.checkins,
      habit.id,
      start,
      src.covered,
      src.weekStart,
      src.today,
    ),
  }));
}

export interface WeekSquare {
  start: LocalDate;
  /** null before the area existed; 'none' when nothing was due. */
  score: number | 'none' | null;
}

/** The six weeks ending with this one, oldest first. */
export function lastSixWeeks(area: Area, src: AreaSources): WeekSquare[] {
  let made: LocalDate | null;
  try {
    made = localDateOf(new Date(parseHlc(area.created_hlc).physical));
  } catch {
    made = null;
  }
  const out: WeekSquare[] = [];
  for (let back = 5; back >= 0; back--) {
    const start = weekBack(src.today, back, src.weekStart);
    const end = weekEnd(start, src.weekStart);
    if (made !== null && end < made) {
      out.push({ start, score: null });
      continue;
    }
    const score = areaScore(weekFigures(area, src, start));
    out.push({ start, score: score === null ? 'none' : score });
  }
  return out;
}

/** The covered days of this week, up to today. */
export function coveredThisWeek(src: AreaSources): LocalDate[] {
  return weekDates(src.today, src.weekStart)
    .filter((d) => d <= src.today && src.covered.has(d))
    .sort();
}
