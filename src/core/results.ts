import {
  addDays,
  weekDates,
  weekdayOf,
  weekStartOf,
  weeklyProgress,
  type CheckinEvent,
  type ScheduleVersion,
} from './habits';
import { goalWindow, linkCovers, type GoalLike, type GoalMove, type LinkLike } from './goals';
import type { IsoWeekday, LocalDate, MoodCheckin } from './types';

/** The latest week that has ended: the one Results opens on. */
export function lastWeekOf(today: LocalDate, weekStart: IsoWeekday = 1): LocalDate {
  return addDays(weekStartOf(today, weekStart), -7);
}

/**
 * The weeks Results can show, first to last, or null while none has ended with anything logged in
 * it (nothing yet, or the first check-in is this week's).
 */
export function resultsRange(
  firstTick: LocalDate | null,
  today: LocalDate,
  weekStart: IsoWeekday = 1,
): { first: LocalDate; last: LocalDate } | null {
  if (firstTick === null) return null;
  const first = weekStartOf(firstTick, weekStart);
  const last = lastWeekOf(today, weekStart);
  return first > last ? null : { first, last };
}

export interface ResultsHabitInput {
  id: string;
  name: string;
  color: string;
  archived: boolean;
}

export interface ResultsGoalInput extends GoalLike {
  name: string;
}

export interface ResultsInput {
  /** First day of the week. */
  week: LocalDate;
  weekStart: IsoWeekday;
  today: LocalDate;
  /** Live habits, in the order they are listed. */
  habits: readonly ResultsHabitInput[];
  schedulesOf: (habitId: string) => readonly ScheduleVersion[];
  /** Check-ins that fall in the week. */
  checkins: readonly CheckinEvent[];
  links: readonly (LinkLike & { created_hlc: string })[];
  goals: readonly ResultsGoalInput[];
  /** Every goal's moves, as `goalMoves` derives them. */
  movesOf: (goalId: string) => readonly GoalMove[];
  /** The week's mood by day: the day's latest value, null once cleared; days without one are absent. */
  moods: Readonly<Record<LocalDate, MoodCheckin['mood']>>;
}

export interface ResultsRow {
  id: string;
  name: string;
  color: string;
  /** The goal that counted it that week (the earliest link); null when none did. */
  goal: string | null;
  days: number;
  target: number;
  hit: boolean;
}

export interface GoalShift {
  goalId: string;
  goal: string;
  /** The habits whose ticks or weeks moved it, in the order they first did. */
  habits: string[];
  from: number;
  to: number;
}

export interface MoodCell {
  date: LocalDate;
  /** The weekday's initial, M T W T F S S. */
  letter: string;
  mood: 1 | 2 | 3 | 4 | 5 | null;
}

export interface WeekResults {
  week: LocalDate;
  last: LocalDate;
  rows: ResultsRow[];
  linked: number;
  linkedHit: number;
  shifts: GoalShift[];
  mood: MoodCell[];
  moodDays: number;
  /** The mean of the logged moods, to one decimal; null with none. */
  moodAverage: string | null;
}

const LETTERS = 'MTWTFSS';

/**
 * One week of results, derived from the log: nothing here is stored. A habit is listed when a
 * schedule was in force by the week's end (archived ones only if something was ticked), is judged
 * by `weeklyProgress` like Today, and is "linked" when a goal counted it on any day of the week
 * (a link in force inside the goal's dates).
 */
export function weekResults(input: ResultsInput): WeekResults {
  const days = weekDates(input.week, input.weekStart);
  const last = days[6]!;
  const goalName = new Map(input.goals.map((g) => [g.id, g]));
  const rows: ResultsRow[] = [];
  for (const h of input.habits) {
    const versions = input.schedulesOf(h.id);
    const p = weeklyProgress(
      versions,
      input.checkins,
      h.id,
      input.week,
      input.weekStart,
      input.today,
    );
    if (p.target <= 0 || (h.archived && p.done === 0)) continue;
    const counted = input.links
      .filter((l) => {
        const goal = goalName.get(l.goal_id);
        if (l.habit_id !== h.id || !goal) return false;
        const w = goalWindow(goal);
        return days.some(
          (d) => linkCovers(l, d) && (!w.from || d >= w.from) && (!w.to || d <= w.to),
        );
      })
      .sort((a, b) => (a.created_hlc < b.created_hlc ? -1 : a.created_hlc > b.created_hlc ? 1 : 0));
    rows.push({
      id: h.id,
      name: h.name,
      color: h.color,
      goal: counted.length ? goalName.get(counted[0]!.goal_id)!.name : null,
      days: p.done,
      target: p.target,
      hit: p.hit,
    });
  }
  const linkedRows = rows.filter((r) => r.goal !== null);

  const name = new Map(input.habits.map((h) => [h.id, h.name]));
  const shifts: GoalShift[] = [];
  for (const g of input.goals) {
    const moves = input.movesOf(g.id);
    const inWeek = moves.filter((m) => m.date >= input.week && m.date <= last);
    if (inWeek.length === 0) continue;
    const before = moves.filter((m) => m.date < input.week);
    const habits = [
      ...new Set(inWeek.map((m) => name.get(m.habit_id)).filter((n): n is string => !!n)),
    ];
    shifts.push({
      goalId: g.id,
      goal: g.name,
      habits,
      from: before.length ? before[before.length - 1]!.total : 0,
      to: inWeek[inWeek.length - 1]!.total,
    });
  }

  const mood = days.map((date): MoodCell => ({
    date,
    letter: LETTERS[weekdayOf(date) - 1]!,
    mood: input.moods[date] ?? null,
  }));
  const logged = mood.filter((m) => m.mood !== null).map((m) => m.mood!);
  const mean = logged.reduce((a, b) => a + b, 0) / (logged.length || 1);
  return {
    week: input.week,
    last,
    rows,
    linked: linkedRows.length,
    linkedHit: linkedRows.filter((r) => r.hit).length,
    shifts,
    mood,
    moodDays: logged.length,
    moodAverage: logged.length ? (Math.round(mean * 10) / 10).toFixed(1) : null,
  };
}
