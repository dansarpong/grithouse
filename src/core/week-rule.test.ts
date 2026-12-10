import { describe, expect, it } from 'vitest';
import { habitWeekFigure, areaScore } from './areas';
import { weekToJudge, weeksToJudge } from './freezes';
import { openQuestWeeks } from './quests';
import { weeklyProgress, type CheckinEvent, type ScheduleVersion } from './habits';
import { WEEK_STARTS_EPOCH, type WeekStarts } from './prefs';
import { openWeekOf, reviewable, weeksAgo } from './results';
import { computeXp, type XpInput } from './xp';
import { dueReminders } from './reminders';

const sched = (rule: ScheduleVersion['rule'], extra: Partial<ScheduleVersion> = {}) =>
  ({
    id: 's',
    created_hlc: '1',
    effective_from: '2026-01-01',
    rule,
    times_per_week: null,
    days: null,
    deleted_at: null,
    ...extra,
  }) satisfies ScheduleVersion;
const add = (d: string, n = 0): CheckinEvent => ({
  id: `${d}${n}`,
  habit_id: 'h',
  local_date: d,
  action: 'add',
  created_hlc: String(n),
  deleted_at: null,
});

// Monday weeks until Sat 12 Dec, Sunday weeks from Sun 13 Dec.
const rule: WeekStarts = [
  [WEEK_STARTS_EPOCH, 1],
  ['2026-12-13', 7],
];

describe('the short week', () => {
  it('caps a times-a-week target by the days in it', () => {
    const v = [sched('times_per_week', { times_per_week: 7 })];
    expect(weeklyProgress(v, [], 'h', '2026-12-09', rule, '2026-12-09').target).toBe(6);
    expect(weeklyProgress(v, [], 'h', '2026-12-16', rule, '2026-12-16').target).toBe(7);
    expect(weeklyProgress(v, [], 'h', '2026-12-09', 1, '2026-12-09').target).toBe(7);
  });
  it('asks daily and set-day habits only for the days inside it', () => {
    const daily = [sched('daily')];
    expect(weeklyProgress(daily, [], 'h', '2026-12-09', rule, '2026-12-12').target).toBe(6);
    const sat = [sched('set_days', { days: [6, 7] })];
    expect(weeklyProgress(sat, [], 'h', '2026-12-09', rule, '2026-12-12').target).toBe(1);
  });
  it('scores an area on the short week by the days inside it', () => {
    const v = [sched('times_per_week', { times_per_week: 6 })];
    const events = ['07', '08', '09', '10', '11', '12'].map((d) => add(`2026-12-${d}`));
    const fig = habitWeekFigure(v, events, 'h', '2026-12-09', new Set(), rule, '2026-12-12');
    expect(fig).toEqual({ done: 6, target: 6 });
    expect(areaScore([fig])).toBe(100);
  });
  it('leaves earlier weeks as they were', () => {
    const v = [sched('times_per_week', { times_per_week: 7 })];
    expect(weeklyProgress(v, [], 'h', '2026-12-02', rule, '2026-12-12').target).toBe(7);
  });
});

describe('results and freezes follow the rule', () => {
  it('opens on the week ending today on its last day', () => {
    expect(openWeekOf('2026-12-12', rule)).toBe('2026-12-07');
    expect(openWeekOf('2026-12-13', rule)).toBe('2026-12-07');
    expect(openWeekOf('2026-12-19', rule)).toBe('2026-12-13');
    expect(weeksAgo('2026-12-07', '2026-12-16', rule)).toBe(1);
    expect(reviewable('2026-12-07', '2026-12-12', rule)).toBe(true);
    expect(reviewable('2026-12-07', '2026-12-11', rule)).toBe(false);
  });
  it('judges the week that just closed', () => {
    expect(weekToJudge('2026-12-14', rule)).toBe('2026-12-07');
    expect(weekToJudge('2026-12-22', rule)).toBe('2026-12-13');
  });
});

describe('xp across a change', () => {
  const base = (over: Partial<XpInput>): XpInput => ({
    ticks: [],
    schedulesOf: () => [sched('times_per_week', { times_per_week: 3 })],
    links: [],
    moodDates: [],
    weekStart: rule,
    today: '2026-12-20',
    ...over,
  });
  const tick = (d: string) => ({ habit_id: 'h', local_date: d, created_hlc: d });
  it('keeps a bonus already earned in a Monday week and pays the short one', () => {
    const t = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-13', '2026-12-14', '2026-12-15'];
    const xp = computeXp(base({ ticks: t.map(tick) }));
    expect(xp.weeks).toBe(2);
    const before = computeXp(base({ ticks: t.slice(0, 3).map(tick), weekStart: 1 }));
    expect(before.weeks).toBe(1);
  });
  it('buckets a Saturday tick with the week it fell in then', () => {
    const t = ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'];
    expect(computeXp(base({ ticks: t.map(tick) })).weeks).toBe(1);
  });
});

describe('reminders on the week rule', () => {
  it('fires the weekly nudge on the last day of the week in force', () => {
    const at = (iso: string) =>
      dueReminders({
        now: new Date(iso),
        timeZone: 'UTC',
        habits: [],
        events: [],
        sundayNudge: true,
        weekStart: rule,
        subscriptionId: 's',
      });
    expect(at('2026-12-12T19:01:00Z').map((r) => r.kind)).toEqual(['sunday']);
    expect(at('2026-12-13T19:01:00Z')).toEqual([]);
    expect(at('2026-12-19T19:01:00Z').map((r) => r.kind)).toEqual(['sunday']);
  });
});

describe('a one-day week between two rules', () => {
  // Wed 9 Dec, Tuesday chosen: Monday 14 Dec is a one-day week, then weeks run Tuesday to Monday.
  const gap: WeekStarts = [
    [WEEK_STARTS_EPOCH, 1],
    ['2026-12-15', 2],
  ];
  it('keeps the week before the one-day week open for quests while its last day can be logged', () => {
    // 7-13 Dec ended Sunday 13 Dec: loggable until Saturday 19 Dec.
    expect(openQuestWeeks('2026-12-15', '2026-12-15', gap)).toEqual([
      '2026-12-07',
      '2026-12-14',
      '2026-12-15',
    ]);
    expect(openQuestWeeks('2026-12-19', '2026-12-15', gap)).toEqual([
      '2026-12-07',
      '2026-12-14',
      '2026-12-15',
    ]);
    expect(openQuestWeeks('2026-12-20', '2026-12-15', gap)).toEqual(['2026-12-14', '2026-12-15']);
    // Without a gap it is the old pair.
    expect(openQuestWeeks('2026-12-07', '2026-12-07', 1)).toEqual(['2026-11-30', '2026-12-07']);
  });
  it('judges both closed weeks for a freeze, oldest first', () => {
    expect(weeksToJudge('2026-12-15', gap)).toEqual(['2026-12-07', '2026-12-14']);
    expect(weeksToJudge('2026-12-14', gap)).toEqual(['2026-12-07']);
    expect(weeksToJudge('2026-12-09')).toEqual(['2026-11-30']);
    expect(weeksToJudge('2026-12-13')).toEqual(['2026-11-30']);
  });
});
