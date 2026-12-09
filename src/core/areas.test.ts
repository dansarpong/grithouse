import { describe, expect, it } from 'vitest';
import {
  areaNameError,
  areaScore,
  habitWeekFigure,
  movedOrder,
  nextAreaOrder,
  restoredName,
  sortAreas,
  weekBack,
} from './areas';
import type { CheckinEvent, ScheduleVersion } from './habits';

let n = 0;
const sched = (
  rule: ScheduleVersion['rule'],
  extra: Partial<ScheduleVersion> = {},
): ScheduleVersion => ({
  id: `v${++n}`,
  created_hlc: String(n).padStart(6, '0'),
  effective_from: '2026-01-01',
  rule,
  times_per_week: null,
  days: null,
  deleted_at: null,
  ...extra,
});
const tick = (habit_id: string, local_date: string): CheckinEvent => ({
  id: `c${++n}`,
  habit_id,
  local_date,
  action: 'add',
  created_hlc: String(n).padStart(6, '0'),
  deleted_at: null,
});
const WEEK = '2026-11-30';
const NONE = new Set<string>();
const SUN = '2026-12-06';

describe('habitWeekFigure', () => {
  it('asks a daily habit for its seven days and a set-days habit for its days', () => {
    const daily = [sched('daily')];
    const days = [sched('set_days', { days: [1, 3, 5] })];
    expect(habitWeekFigure(daily, [], 'h', WEEK, NONE, 1, SUN)).toEqual({ done: 0, target: 7 });
    expect(
      habitWeekFigure(
        days,
        [tick('h', '2026-11-30'), tick('h', '2026-12-01')],
        'h',
        WEEK,
        NONE,
        1,
        SUN,
      ),
    ).toEqual({ done: 1, target: 3 });
  });
  it('drops a covered due day from a set-days habit, with its tick', () => {
    const v = [sched('set_days', { days: [1, 3, 5] })];
    const covered = new Set(['2026-12-02']);
    expect(habitWeekFigure(v, [tick('h', '2026-12-02')], 'h', WEEK, covered, 1, SUN)).toEqual({
      done: 0,
      target: 2,
    });
  });
  it('lowers a times-a-week target by one per covered due day, never below 0', () => {
    const v = [sched('times_per_week', { times_per_week: 3 })];
    const covered = new Set(['2026-12-01']);
    expect(habitWeekFigure(v, [], 'h', WEEK, covered, 1, SUN).target).toBe(2);
    const many = new Set(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']);
    expect(habitWeekFigure(v, [], 'h', WEEK, many, 1, SUN).target).toBe(0);
  });
  it('asks a covered day of nobody who was not due that day', () => {
    const v = [sched('set_days', { days: [1] })];
    expect(habitWeekFigure(v, [], 'h', WEEK, new Set(['2026-12-02']), 1, SUN).target).toBe(1);
  });
  it('asks a habit that began on Thursday only for the days it existed', () => {
    const v = [sched('daily', { effective_from: '2026-12-03' })];
    expect(
      habitWeekFigure(
        v,
        [tick('h', '2026-12-03'), tick('h', '2026-12-04')],
        'h',
        WEEK,
        NONE,
        1,
        SUN,
      ),
    ).toEqual({ done: 2, target: 4 });
    const t = [sched('times_per_week', { times_per_week: 5, effective_from: '2026-12-03' })];
    expect(habitWeekFigure(t, [], 'h', WEEK, NONE, 1, SUN).target).toBe(4);
  });
  it('asks nothing before the first schedule', () => {
    const v = [sched('daily', { effective_from: '2026-12-20' })];
    expect(habitWeekFigure(v, [], 'h', WEEK, NONE, 1, SUN)).toEqual({ done: 0, target: 0 });
  });
  it('judges the open week by the rule in force today', () => {
    const v = [
      sched('daily'),
      sched('times_per_week', { times_per_week: 2, effective_from: '2026-12-02' }),
    ];
    expect(habitWeekFigure(v, [], 'h', WEEK, NONE, 1, '2026-12-03').target).toBe(2);
  });
});

describe('areaScore', () => {
  it('is the mean of each habit capped at its target, rounded', () => {
    expect(
      areaScore([
        { done: 2, target: 3 },
        { done: 4, target: 7 },
        { done: 5, target: 5 },
        { done: 38, target: 56 },
      ]),
    ).toBe(73);
    expect(areaScore([{ done: 9, target: 3 }])).toBe(100);
    expect(areaScore([{ done: 0, target: 4 }])).toBe(0);
  });
  it('leaves out a habit that asks nothing and is null when nothing is asked', () => {
    expect(
      areaScore([
        { done: 0, target: 0 },
        { done: 1, target: 2 },
      ]),
    ).toBe(50);
    expect(areaScore([{ done: 0, target: 0 }])).toBeNull();
    expect(areaScore([])).toBeNull();
  });
});

describe('areas list rules', () => {
  const areas = [
    { id: 'a', name: 'Health', sort_order: 2 },
    { id: 'b', name: 'Craft', sort_order: 1 },
    { id: 'c', name: 'Mind', sort_order: 3 },
  ];
  it('orders by sort order', () => {
    expect(sortAreas(areas).map((a) => a.id)).toEqual(['b', 'a', 'c']);
  });
  it('refuses an empty name and a name that matches another ignoring case and spaces', () => {
    expect(areaNameError(areas, '   ')).toBe('empty');
    expect(areaNameError(areas, ' health ')).toBe('taken');
    expect(areaNameError(areas, 'health', 'a')).toBeNull();
    expect(areaNameError(areas, 'Home')).toBeNull();
  });
  it('puts a new area last', () => {
    expect(nextAreaOrder(areas)).toBe(4);
    expect(nextAreaOrder([])).toBe(1);
  });
  it('moves a row to the midpoint of its new neighbours, or past the end', () => {
    const o = sortAreas(areas);
    expect(movedOrder(o, 0, -1)).toBeNull();
    expect(movedOrder(o, 2, 1)).toBeNull();
    expect(movedOrder(o, 2, -1)).toBe(1.5);
    expect(movedOrder(o, 0, 1)).toBe(2.5);
    expect(movedOrder(o, 1, 1)).toBe(4);
    expect(movedOrder(o, 1, -1)).toBe(0);
  });
  it('counts weeks back from the one holding today', () => {
    expect(weekBack('2026-12-09', 0)).toBe('2026-12-07');
    expect(weekBack('2026-12-09', 5)).toBe('2026-11-02');
  });
  it('restores under the same name, or the first free "<Name> 2", cut to 30 characters', () => {
    expect(restoredName(areas, 'Home')).toBe('Home');
    expect(restoredName(areas, 'health')).toBe('health 2');
    expect(restoredName([...areas, { id: 'd', name: 'Health 2' }], 'Health')).toBe('Health 3');
    const long = 'x'.repeat(30);
    const out = restoredName([{ id: 'z', name: long }], long);
    expect(out).toBe(`${'x'.repeat(28)} 2`);
    expect([...out].length).toBe(30);
  });
});
