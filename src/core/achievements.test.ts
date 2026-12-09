import { describe, expect, it } from 'vitest';
import {
  ACHIEVEMENTS,
  achievementProgress,
  isListed,
  perfectWeeks,
  runsOf,
  type AchievementHabit,
  type AchievementInput,
} from './achievements';
import { addDays, type CheckinEvent, type ScheduleVersion } from './habits';

let n = 0;
const sched = (
  rule: ScheduleVersion['rule'],
  extra: Partial<ScheduleVersion> = {},
): ScheduleVersion => ({
  id: `v${++n}`,
  created_hlc: String(n).padStart(6, '0'),
  effective_from: '2026-01-05',
  rule,
  times_per_week: null,
  days: null,
  deleted_at: null,
  ...extra,
});
const tick = (
  habit_id: string,
  local_date: string,
  action: 'add' | 'remove' = 'add',
): CheckinEvent => ({
  id: `c${++n}`,
  habit_id,
  local_date,
  action,
  created_hlc: String(n).padStart(6, '0'),
  deleted_at: null,
});
const habit = (
  id: string,
  schedules: ScheduleVersion[],
  goneOn: string | null = null,
): AchievementHabit => ({
  id,
  name: id,
  schedules,
  goneOn,
});
const days = (id: string, from: string, count: number, skip: string[] = []) =>
  Array.from({ length: count }, (_, i) => addDays(from, i))
    .filter((d) => !skip.includes(d))
    .map((d) => tick(id, d));
const NONE = new Set<string>();
const input = (over: Partial<AchievementInput> = {}): AchievementInput => ({
  weekStart: 1,
  today: '2026-12-09',
  habits: [],
  ticks: [],
  covered: NONE,
  linkDates: [],
  goalsAchieved: [],
  reviewDates: [],
  taskDates: [],
  journalDates: [],
  tasksOn: true,
  journalOn: true,
  ...over,
});
const get = (i: AchievementInput, key: string) =>
  achievementProgress(i).find((p) => p.key === key)!;

describe('catalogue', () => {
  it('has the 18 tiles with unique keys', () => {
    expect(ACHIEVEMENTS).toHaveLength(18);
    expect(new Set(ACHIEVEMENTS.map((a) => a.key)).size).toBe(18);
    expect(achievementProgress(input())).toHaveLength(18);
  });
});

describe('runs', () => {
  const daily = habit('read', [sched('daily')]);
  it('reaches 7 on the seventh done day, and a missed due day breaks it', () => {
    const r = runsOf(daily, days('read', '2026-11-01', 7), NONE, 1, '2026-12-09', [7, 30]);
    expect(r.best).toBe(7);
    expect(r.at.get(7)).toBe('2026-11-07');
    const broke = runsOf(
      daily,
      days('read', '2026-11-01', 8, ['2026-11-04']),
      NONE,
      1,
      '2026-12-09',
      [7],
    );
    expect(broke.best).toBe(4);
    expect(broke.at.has(7)).toBe(false);
  });

  it('skips a day the habit is not due, and a freeze bridges a day', () => {
    const weekdays = habit('w', [sched('set_days', { days: [1, 2, 3, 4, 5] })]);
    const five = days('w', '2026-11-02', 5);
    const nextWeek = days('w', '2026-11-09', 2);
    expect(runsOf(weekdays, [...five, ...nextWeek], NONE, 1, '2026-12-09', [7]).at.get(7)).toBe(
      '2026-11-10',
    );
    const gap = days('read', '2026-11-01', 7, ['2026-11-03']);
    expect(runsOf(daily, gap, NONE, 1, '2026-12-09', [6]).best).toBe(4);
    expect(runsOf(daily, gap, new Set(['2026-11-03']), 1, '2026-12-09', [6]).best).toBe(6);
  });

  it('does not break on today, which is still open', () => {
    const r = runsOf(daily, days('read', '2026-12-02', 7), NONE, 1, '2026-12-09', [7]);
    expect(r.best).toBe(7);
    expect(runsOf(daily, days('read', '2026-12-02', 7), NONE, 1, '2026-12-10', [7]).best).toBe(7);
  });

  it('counts the done days of each week that hit a times-a-week target', () => {
    const tw = habit('t', [sched('times_per_week', { times_per_week: 3 })]);
    const ticks = [
      ...['2026-11-02', '2026-11-04', '2026-11-06'].map((d) => tick('t', d)),
      ...['2026-11-09', '2026-11-10', '2026-11-12', '2026-11-14'].map((d) => tick('t', d)),
    ];
    const r = runsOf(tw, ticks, NONE, 1, '2026-12-09', [7]);
    expect(r.best).toBe(7);
    expect(r.at.get(7)).toBe('2026-11-14');
    const missed = runsOf(
      tw,
      [...ticks.slice(0, 3), tick('t', '2026-11-10')],
      NONE,
      1,
      '2026-12-09',
      [7],
    );
    expect(missed.best).toBe(3);
  });
});

describe('perfect weeks', () => {
  const a = habit('a', [sched('daily')]);
  it('counts finished weeks where every due habit hit its target', () => {
    const ticks = [...days('a', '2026-11-02', 7), ...days('a', '2026-11-09', 6)];
    expect(perfectWeeks([a], ticks, NONE, 1, '2026-12-09')).toEqual(['2026-11-08']);
    expect(perfectWeeks([a], ticks, new Set(['2026-11-15']), 1, '2026-11-25').slice(0, 2)).toEqual([
      '2026-11-08',
      '2026-11-15',
    ]);
  });

  it('never counts the week in progress or a week with nothing due', () => {
    expect(perfectWeeks([a], days('a', '2026-12-07', 3), NONE, 1, '2026-12-09')).toEqual([]);
    expect(perfectWeeks([], [], NONE, 1, '2026-12-09')).toEqual([]);
  });
});

describe('achievementProgress', () => {
  it('earns by the day the log shows it, not the day noticed', () => {
    const i = input({
      habits: [habit('read', [sched('daily')])],
      ticks: days('read', '2026-11-01', 7),
      linkDates: ['2026-11-20', '2026-11-03'],
      goalsAchieved: [{ id: 'g1', on: '2026-12-01' }],
      reviewDates: ['2026-11-09'],
    });
    expect(get(i, 'first-tick')).toMatchObject({ met: true, on: '2026-11-01' });
    expect(get(i, 'run-7')).toMatchObject({ met: true, on: '2026-11-07', habitId: 'read' });
    expect(get(i, 'run-30')).toMatchObject({ met: false, now: 7, of: 30, habitId: 'read' });
    expect(get(i, 'linked').on).toBe('2026-11-03');
    expect(get(i, 'goal-1')).toMatchObject({ met: true, on: '2026-12-01', goalId: 'g1' });
    expect(get(i, 'goal-5')).toMatchObject({ met: false, now: 1 });
    expect(get(i, 'review-1').on).toBe('2026-11-09');
  });

  it('counts one habit for the per-habit tiles and names the one closest', () => {
    const i = input({
      habits: [habit('a', [sched('daily')]), habit('b', [sched('daily')])],
      ticks: [...days('a', '2026-09-01', 61), ...days('b', '2026-09-01', 20)],
    });
    expect(get(i, 'days-100')).toMatchObject({ met: false, now: 61, of: 100, habitId: 'a' });
    expect(get(i, 'ticks-1000')).toMatchObject({ met: false, now: 81 });
  });

  it('counts a day only while the latest event for it is an add', () => {
    const ticks = [tick('a', '2026-12-01'), tick('a', '2026-12-01', 'remove')];
    const i = input({ habits: [habit('a', [sched('daily')])], ticks });
    expect(get(i, 'first-tick').met).toBe(false);
  });

  it('earns Back again after 7 or more days away', () => {
    const away = input({
      habits: [habit('a', [sched('daily')])],
      ticks: [tick('a', '2026-11-01'), tick('a', '2026-11-08')],
    });
    expect(get(away, 'back')).toMatchObject({ met: true, on: '2026-11-08' });
    const near = input({
      habits: [habit('a', [sched('daily')])],
      ticks: [tick('a', '2026-11-01'), tick('a', '2026-11-07')],
    });
    expect(get(near, 'back').met).toBe(false);
  });

  it('counts tasks and journal days, and lists a module tile only when on or earned', () => {
    const i = input({
      taskDates: Array.from({ length: 50 }, (_, k) => addDays('2026-10-01', k)),
      journalDates: ['2026-12-01'],
      tasksOn: false,
      journalOn: false,
    });
    expect(get(i, 'tasks-50')).toMatchObject({ met: true, on: '2026-11-19' });
    expect(get(i, 'journal-30')).toMatchObject({ met: false, now: 1 });
    const defOf = (key: string) => ACHIEVEMENTS.find((a) => a.key === key)!;
    expect(isListed(defOf('tasks-50'), i, true)).toBe(true);
    expect(isListed(defOf('journal-30'), i, false)).toBe(false);
    expect(isListed(defOf('journal-30'), { ...i, journalOn: true }, false)).toBe(true);
    expect(isListed(defOf('first-tick'), i, false)).toBe(true);
  });
});
