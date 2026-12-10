import { habitWeekFigure } from './areas';
import {
  addDays,
  dayState,
  nextWeek,
  weekDates,
  weekStartOf,
  type CheckinEvent,
  type ScheduleVersion,
  type WeekRule,
} from './habits';
import type { LocalDate } from './types';

export type TrendRange = 'weeks12' | 'months6' | 'year';

export const RANGE_PERIODS: Record<TrendRange, { unit: 'week' | 'month'; count: number }> = {
  weeks12: { unit: 'week', count: 12 },
  months6: { unit: 'week', count: 26 },
  year: { unit: 'month', count: 12 },
};

export interface TrendHabit {
  id: string;
  schedules: readonly ScheduleVersion[];
  /** The day it was archived: it asks nothing from then on. */
  archivedOn: LocalDate | null;
}

export interface TrendsInput {
  habits: readonly TrendHabit[];
  /** Every check-in of those habits, amounts already turned into ticks. */
  ticks: readonly CheckinEvent[];
  moods: readonly { local_date: LocalDate; mood: number | null }[];
  covered: ReadonlySet<LocalDate>;
  today: LocalDate;
  weekStart: WeekRule;
  /** The day the earliest habit began; null with no habit. */
  firstDay: LocalDate | null;
  range: TrendRange;
}

export interface TrendBar {
  first: LocalDate;
  last: LocalDate;
  /** The period in progress: not final. */
  current: boolean;
  /** Habits whose weekly target was hit, of `due` habits that were asked one. */
  hit: number;
  due: number;
  ticks: number;
  /** Mean mood, or null with no mood in the period. */
  mood: number | null;
}

export interface Trends {
  /** Under one full week: no charts. */
  empty: boolean;
  unit: 'week' | 'month';
  bars: TrendBar[];
  /** At least two periods have a mood: the mood chart shows. */
  hasMood: boolean;
}

const monthOf = (d: LocalDate) => d.slice(0, 7);
const monthFirst = (m: string): LocalDate => `${m}-01`;
function nextMonth(m: string): string {
  const [y, mo] = m.split('-').map(Number) as [number, number];
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`;
}
const monthLast = (m: string): LocalDate => addDays(monthFirst(nextMonth(m)), -1);

interface Week {
  first: LocalDate;
  last: LocalDate;
  days: LocalDate[];
}

/** Every week from the one holding `from` to the one holding `today`, oldest first. */
function weeksBetween(from: LocalDate, today: LocalDate, rule: WeekRule): Week[] {
  const out: Week[] = [];
  let first = weekStartOf(from, rule);
  const stop = weekStartOf(today, rule);
  while (first <= stop && out.length < 2000) {
    const days = weekDates(first, rule);
    out.push({ first, last: days[days.length - 1]!, days });
    first = nextWeek(first, rule);
  }
  return out;
}

/**
 * The three Trends series, derived from the log on every read. A week asks what Results asks (the
 * rule in force, covered days left out, a short week judged by its own days); a week with nothing
 * due has `due` 0 and is a gap, never a zero. History starts at the first week with a habit.
 */
export function trendsOf(input: TrendsInput): Trends {
  const { habits, today, range } = input;
  const { unit, count } = RANGE_PERIODS[range];
  const none: Trends = { empty: true, unit, bars: [], hasMood: false };
  if (!input.firstDay || input.firstDay > today) return none;
  const weeks = weeksBetween(input.firstDay, today, input.weekStart);
  if (weeks.length < 2) return none;

  const byHabit = new Map<string, CheckinEvent[]>();
  const done = new Set<string>();
  const groups = new Map<string, CheckinEvent[]>();
  for (const e of input.ticks) {
    if (e.deleted_at) continue;
    (byHabit.get(e.habit_id) ?? byHabit.set(e.habit_id, []).get(e.habit_id)!).push(e);
    const key = `${e.habit_id}|${e.local_date}`;
    (groups.get(key) ?? groups.set(key, []).get(key)!).push(e);
  }
  const live = new Set(habits.map((h) => h.id));
  for (const [key, list] of groups) {
    const [habit, date] = key.split('|') as [string, LocalDate];
    if (live.has(habit) && dayState(list, habit, date) === 'done') done.add(key);
  }
  const moodDays = new Map<LocalDate, number[]>();
  for (const m of input.moods)
    if (m.mood !== null)
      (moodDays.get(m.local_date) ?? moodDays.set(m.local_date, []).get(m.local_date)!).push(
        m.mood,
      );

  const weekFigure = (w: Week) => {
    let hit = 0;
    let due = 0;
    for (const h of habits) {
      if (h.archivedOn && h.archivedOn <= w.first) continue;
      const f = habitWeekFigure(
        h.schedules,
        byHabit.get(h.id) ?? [],
        h.id,
        w.first,
        input.covered,
        input.weekStart,
        today,
      );
      if (f.target <= 0) continue;
      due += 1;
      if (f.done >= f.target) hit += 1;
    }
    return { hit, due };
  };
  const ticksIn = (first: LocalDate, last: LocalDate) => {
    let n = 0;
    for (const key of done) {
      const date = key.slice(key.indexOf('|') + 1);
      if (date >= first && date <= last) n += 1;
    }
    return n;
  };
  const moodIn = (first: LocalDate, last: LocalDate): number | null => {
    let sum = 0;
    let n = 0;
    for (const [date, values] of moodDays)
      if (date >= first && date <= last)
        for (const v of values) {
          sum += v;
          n += 1;
        }
    return n ? sum / n : null;
  };

  let bars: TrendBar[];
  if (unit === 'week') {
    bars = weeks.map((w) => ({
      first: w.first,
      last: w.last,
      current: today >= w.first && today <= w.last,
      ...weekFigure(w),
      ticks: ticksIn(w.first, w.last),
      mood: moodIn(w.first, w.last),
    }));
  } else {
    const figures = new Map(weeks.map((w) => [w.first, weekFigure(w)]));
    const months: string[] = [];
    for (let m = monthOf(input.firstDay); m <= monthOf(today); m = nextMonth(m)) months.push(m);
    bars = months.map((m) => {
      const first = monthFirst(m);
      const last = monthLast(m);
      let hit = 0;
      let due = 0;
      for (const w of weeks)
        if (w.first >= first && w.first <= last) {
          const f = figures.get(w.first)!;
          hit += f.hit;
          due += f.due;
        }
      return {
        first,
        last,
        current: monthOf(today) === m,
        hit,
        due,
        ticks: ticksIn(first, last),
        mood: moodIn(first, last),
      };
    });
  }
  bars = bars.slice(-count);
  return { empty: false, unit, bars, hasMood: bars.filter((b) => b.mood !== null).length >= 2 };
}

/** A month's share of asked targets that were hit, as a whole percent; null when none was asked. */
export const share = (b: Pick<TrendBar, 'hit' | 'due'>): number | null =>
  b.due > 0 ? Math.round((b.hit / b.due) * 100) : null;
