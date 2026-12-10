import { habitWeekFigure } from './areas';
import {
  addDays,
  dayState,
  daysBetween,
  isDue,
  scheduleInForce,
  nextWeek,
  weekDates,
  weekEnd,
  weekStartOf,
  type WeekRule,
  type CheckinEvent,
  type ScheduleVersion,
} from './habits';
import { isPerfectWeek } from './freezes';
import type { LocalDate } from './types';

export type AchievementKey =
  | 'first-tick'
  | 'linked'
  | 'run-7'
  | 'run-30'
  | 'run-100'
  | 'perfect-1'
  | 'perfect-4'
  | 'perfect-12'
  | 'days-100'
  | 'days-365'
  | 'ticks-1000'
  | 'goal-1'
  | 'goal-5'
  | 'review-1'
  | 'review-12'
  | 'back'
  | 'tasks-50'
  | 'journal-30';

/** What a tile counts, which decides the words of its progress. */
export type AchievementUnit =
  'tick' | 'link' | 'due day' | 'week' | 'day' | 'goal' | 'review' | 'return' | 'task';

export interface AchievementDef {
  key: AchievementKey;
  title: string;
  /** Always a line of what earns it (P2-M12Rules a). */
  line: string;
  unit: AchievementUnit;
  /** The count that earns it. */
  of: number;
  /** A module the tile belongs to: left out while it is off, unless earned. */
  module: 'tasks' | 'journal' | null;
  /** The count is one habit's: the tile names the habit closest. */
  perHabit: boolean;
}

/** The catalogue (P2-M12Rules a): fixed, in this order, which breaks ties between tiles. */
export const ACHIEVEMENTS: readonly AchievementDef[] = [
  {
    key: 'first-tick',
    title: 'First tick',
    line: 'Tick a habit for the first time.',
    unit: 'tick',
    of: 1,
    module: null,
    perHabit: false,
  },
  {
    key: 'linked',
    title: 'Linked up',
    line: 'Link a habit to a goal.',
    unit: 'link',
    of: 1,
    module: null,
    perHabit: false,
  },
  {
    key: 'run-7',
    title: 'First 7-day run',
    line: 'One habit done on 7 of its due days in a row.',
    unit: 'due day',
    of: 7,
    module: null,
    perHabit: true,
  },
  {
    key: 'run-30',
    title: '30-day run',
    line: 'One habit done on 30 of its due days in a row.',
    unit: 'due day',
    of: 30,
    module: null,
    perHabit: true,
  },
  {
    key: 'run-100',
    title: '100-day run',
    line: 'One habit done on 100 of its due days in a row.',
    unit: 'due day',
    of: 100,
    module: null,
    perHabit: true,
  },
  {
    key: 'perfect-1',
    title: 'First perfect week',
    line: 'Every habit due hit its target in one week.',
    unit: 'week',
    of: 1,
    module: null,
    perHabit: false,
  },
  {
    key: 'perfect-4',
    title: '4 perfect weeks',
    line: 'Four perfect weeks, in total.',
    unit: 'week',
    of: 4,
    module: null,
    perHabit: false,
  },
  {
    key: 'perfect-12',
    title: '12 perfect weeks',
    line: 'Twelve perfect weeks, in total.',
    unit: 'week',
    of: 12,
    module: null,
    perHabit: false,
  },
  {
    key: 'days-100',
    title: '100 days of one habit',
    line: 'One habit done on 100 days, in total.',
    unit: 'day',
    of: 100,
    module: null,
    perHabit: true,
  },
  {
    key: 'days-365',
    title: '365 days of one habit',
    line: 'One habit done on 365 days, in total.',
    unit: 'day',
    of: 365,
    module: null,
    perHabit: true,
  },
  {
    key: 'ticks-1000',
    title: '1,000 ticks',
    line: 'Ticks across all your habits.',
    unit: 'tick',
    of: 1000,
    module: null,
    perHabit: false,
  },
  {
    key: 'goal-1',
    title: 'First goal reached',
    line: 'Mark a goal achieved.',
    unit: 'goal',
    of: 1,
    module: null,
    perHabit: false,
  },
  {
    key: 'goal-5',
    title: '5 goals reached',
    line: 'Five goals marked achieved.',
    unit: 'goal',
    of: 5,
    module: null,
    perHabit: false,
  },
  {
    key: 'review-1',
    title: 'First weekly review',
    line: 'Open the week’s results.',
    unit: 'review',
    of: 1,
    module: null,
    perHabit: false,
  },
  {
    key: 'review-12',
    title: '12 weekly reviews',
    line: 'Twelve weeks reviewed.',
    unit: 'review',
    of: 12,
    module: null,
    perHabit: false,
  },
  {
    key: 'back',
    title: 'Back again',
    line: 'Tick a habit after 7 or more days away.',
    unit: 'return',
    of: 1,
    module: null,
    perHabit: false,
  },
  {
    key: 'tasks-50',
    title: '50 tasks done',
    line: 'Fifty tasks marked done.',
    unit: 'task',
    of: 50,
    module: 'tasks',
    perHabit: false,
  },
  {
    key: 'journal-30',
    title: '30 journal days',
    line: 'Something written in the journal on 30 days.',
    unit: 'day',
    of: 30,
    module: 'journal',
    perHabit: false,
  },
];

export interface AchievementHabit {
  id: string;
  name: string;
  schedules: readonly ScheduleVersion[];
  /** The day it was archived or deleted: weeks after it don't ask anything of the habit. */
  goneOn: LocalDate | null;
}

export interface AchievementInput {
  weekStart: WeekRule;
  today: LocalDate;
  habits: readonly AchievementHabit[];
  /** Every check-in as a tick event (an amount habit's day is done at its target). */
  ticks: readonly CheckinEvent[];
  /** Days a freeze covers. */
  covered: ReadonlySet<LocalDate>;
  /** `linked_on` of every link. */
  linkDates: readonly LocalDate[];
  /** Goals marked achieved, with the closing day. */
  goalsAchieved: readonly { id: string; on: LocalDate }[];
  /** The day each weekly review was recorded (one per week). */
  reviewDates: readonly LocalDate[];
  /** The day each task was first completed (one per task). */
  taskDates: readonly LocalDate[];
  /** Days with a journal entry. */
  journalDates: readonly LocalDate[];
  tasksOn: boolean;
  journalOn: boolean;
}

export interface AchievementProgress {
  key: AchievementKey;
  /** The log earns it now. */
  met: boolean;
  /** The day the log earned it. */
  on: LocalDate | null;
  /** How far along, never above `of` once met. */
  now: number;
  of: number;
  /** The habit that earned it, or is closest (per-habit tiles). */
  habitId: string | null;
  /** The goal that earned it (First goal reached). */
  goalId: string | null;
}

const sorted = (dates: Iterable<LocalDate>): LocalDate[] => [...dates].sort();

/** The day the nth of `dates` fell on (1-based), or null when there are fewer. */
const nth = (dates: readonly LocalDate[], n: number): LocalDate | null =>
  sorted(dates)[n - 1] ?? null;

/** A habit's done days: the latest tick event of a day decides it. */
function doneDays(events: readonly CheckinEvent[], habitId: string): LocalDate[] {
  const days = new Map<LocalDate, CheckinEvent[]>();
  for (const e of events) {
    if (e.deleted_at) continue;
    const list = days.get(e.local_date);
    if (list) list.push(e);
    else days.set(e.local_date, [e]);
  }
  const out: LocalDate[] = [];
  for (const [date, list] of days) if (dayState(list, habitId, date) === 'done') out.push(date);
  return out.sort();
}

export interface Run {
  /** The longest run so far. */
  best: number;
  /** The day each length in `marks` was first reached. */
  at: Map<number, LocalDate>;
}

/**
 * A habit's runs (P2-M12Rules b): done on its due days in a row. A day it isn't due is skipped and a
 * freeze bridges a day (adds nothing); a due day not done (before today) breaks the run. A
 * times-a-week habit counts the done days of each week that hit its target, and a week that missed
 * it ends the run. Today's open day and a week still running break nothing.
 */
export function runsOf(
  h: AchievementHabit,
  events: readonly CheckinEvent[],
  covered: ReadonlySet<LocalDate>,
  weekStart: WeekRule,
  today: LocalDate,
  marks: readonly number[],
): Run {
  const mine = events.filter((e) => e.habit_id === h.id);
  const done = new Set(doneDays(mine, h.id));
  const first = h.schedules
    .filter((v) => !v.deleted_at)
    .map((v) => v.effective_from)
    .sort()[0];
  const out: Run = { best: 0, at: new Map() };
  if (!first) return out;
  let run = 0;
  const reach = (date: LocalDate) => {
    out.best = Math.max(out.best, run);
    for (const m of marks) if (run >= m && !out.at.has(m)) out.at.set(m, date);
  };
  for (let w = weekStartOf(first, weekStart); w <= today; w = nextWeek(w, weekStart)) {
    const days = weekDates(w, weekStart);
    const last = days[days.length - 1]!;
    const rule = scheduleInForce(h.schedules, today < last ? today : last);
    if (rule?.rule === 'times_per_week') {
      const fig = habitWeekFigure(h.schedules, mine, h.id, w, covered, weekStart, today);
      const dates = days.filter((d) => d <= today && done.has(d));
      if (fig.target === 0 && dates.length === 0) continue;
      if (dates.length >= fig.target) {
        const before = run;
        for (let i = 0; i < dates.length; i++) {
          run = before + i + 1;
          // The week counts once it has hit its target.
          reach(dates[Math.max(i, fig.target - 1)]!);
        }
      } else if (last < today) run = 0;
      continue;
    }
    for (const d of days) {
      if (d > today || !isDue(h.schedules, d) || covered.has(d)) continue;
      if (done.has(d)) {
        run += 1;
        reach(d);
      } else if (d < today) run = 0;
    }
  }
  return out;
}

/** The weeks that were perfect (P2-M12Rules d), by their last day, oldest first: only weeks that are over. */
export function perfectWeeks(
  habits: readonly AchievementHabit[],
  events: readonly CheckinEvent[],
  covered: ReadonlySet<LocalDate>,
  weekStart: WeekRule,
  today: LocalDate,
): LocalDate[] {
  const first = habits
    .flatMap((h) => h.schedules.filter((v) => !v.deleted_at).map((v) => v.effective_from))
    .sort()[0];
  if (!first) return [];
  const byHabit = new Map<string, CheckinEvent[]>();
  for (const e of events) {
    const list = byHabit.get(e.habit_id);
    if (list) list.push(e);
    else byHabit.set(e.habit_id, [e]);
  }
  const out: LocalDate[] = [];
  for (
    let w = weekStartOf(first, weekStart);
    weekEnd(w, weekStart) < today;
    w = nextWeek(w, weekStart)
  ) {
    const last = weekEnd(w, weekStart);
    const figures = habits
      .filter((h) => h.goneOn === null || w <= h.goneOn)
      .map((h) => {
        const mine = (byHabit.get(h.id) ?? []).filter(
          (e) => e.local_date >= w && e.local_date <= last,
        );
        return habitWeekFigure(h.schedules, mine, h.id, w, covered, weekStart, today);
      });
    if (isPerfectWeek(figures)) out.push(last);
  }
  return out;
}

/**
 * Every achievement's standing, derived from the log alone (P2-M12Rules). An unlock is stored the first
 * time the log shows it and never taken back, so this only decides new ones and the not-yet progress.
 */
export function achievementProgress(input: AchievementInput): AchievementProgress[] {
  const { habits, ticks, today, weekStart } = input;
  const byHabit = habits.map((h) => ({
    h,
    days: doneDays(
      ticks.filter((e) => e.habit_id === h.id),
      h.id,
    ),
  }));
  const everyDay = new Set<LocalDate>();
  const dayDates: LocalDate[] = [];
  for (const { days } of byHabit) {
    for (const d of days) {
      everyDay.add(d);
      dayDates.push(d);
    }
  }
  const runMarks = [7, 30, 100];
  const runs = habits.map((h) => ({
    h,
    run: runsOf(h, ticks, input.covered, weekStart, today, runMarks),
  }));
  const perfect = perfectWeeks(habits, ticks, input.covered, weekStart, today);
  const ordered = sorted(everyDay);
  let backOn: LocalDate | null = null;
  for (let i = 1; i < ordered.length && !backOn; i++)
    if (daysBetween(ordered[i - 1]!, ordered[i]!) >= 7) backOn = ordered[i]!;
  const goals = [...input.goalsAchieved].sort((a, b) =>
    a.on < b.on ? -1 : a.on > b.on ? 1 : a.id < b.id ? -1 : 1,
  );

  const count = (
    key: AchievementKey,
    of: number,
    dates: readonly LocalDate[],
  ): AchievementProgress => ({
    key,
    met: dates.length >= of,
    on: nth(dates, of),
    now: Math.min(dates.length, of),
    of,
    habitId: null,
    goalId: null,
  });
  const perHabit = (
    key: AchievementKey,
    of: number,
    pick: (x: { days: LocalDate[]; run: Run }) => { now: number; on: LocalDate | null },
  ): AchievementProgress => {
    const all = byHabit.map((b) => ({
      id: b.h.id,
      ...pick({ days: b.days, run: runs.find((r) => r.h.id === b.h.id)!.run }),
    }));
    // The habit that earned it first, else the one closest.
    const met = all
      .filter((x) => x.now >= of && x.on)
      .sort((x, y) => (x.on! < y.on! ? -1 : x.on! > y.on! ? 1 : x.id < y.id ? -1 : 1));
    const close = [...all].sort((x, y) => y.now - x.now || (x.id < y.id ? -1 : 1));
    const best = met[0] ?? close[0] ?? null;
    return {
      key,
      met: met.length > 0,
      on: met[0]?.on ?? null,
      now: Math.min(best?.now ?? 0, of),
      of,
      habitId: best && best.now > 0 ? best.id : null,
      goalId: null,
    };
  };
  const base = new Map<AchievementKey, AchievementProgress>();
  const put = (p: AchievementProgress) => base.set(p.key, p);
  put(count('first-tick', 1, dayDates));
  put(count('linked', 1, input.linkDates));
  for (const [key, of] of [
    ['run-7', 7],
    ['run-30', 30],
    ['run-100', 100],
  ] as const)
    put(perHabit(key, of, (x) => ({ now: x.run.best, on: x.run.at.get(of) ?? null })));
  for (const [key, of] of [
    ['perfect-1', 1],
    ['perfect-4', 4],
    ['perfect-12', 12],
  ] as const)
    put(count(key, of, perfect));
  for (const [key, of] of [
    ['days-100', 100],
    ['days-365', 365],
  ] as const)
    put(perHabit(key, of, (x) => ({ now: x.days.length, on: x.days[of - 1] ?? null })));
  put(count('ticks-1000', 1000, dayDates));
  put({
    ...count(
      'goal-1',
      1,
      goals.map((g) => g.on),
    ),
    goalId: goals[0]?.id ?? null,
  });
  put(
    count(
      'goal-5',
      5,
      goals.map((g) => g.on),
    ),
  );
  put(count('review-1', 1, input.reviewDates));
  put(count('review-12', 12, input.reviewDates));
  put({
    key: 'back',
    met: backOn !== null,
    on: backOn,
    now: backOn ? 1 : 0,
    of: 1,
    habitId: null,
    goalId: null,
  });
  put(count('tasks-50', 50, input.taskDates));
  put(count('journal-30', 30, input.journalDates));
  return ACHIEVEMENTS.map((a) => base.get(a.key)!);
}

/** Whether a tile is listed: a module that is off leaves its tile out unless it was earned. */
export function isListed(
  def: AchievementDef,
  input: Pick<AchievementInput, 'tasksOn' | 'journalOn'>,
  earned: boolean,
): boolean {
  if (earned || def.module === null) return true;
  return def.module === 'tasks' ? input.tasksOn : input.journalOn;
}
