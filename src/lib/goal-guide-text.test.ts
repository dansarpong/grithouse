import { describe, expect, it } from 'vitest';
import type { GuideInput } from '../core/goal-guide';
import { habitList, readBack } from './goal-guide-text';
import { weeklyTargetText } from './habit-text';

const total: GuideInput = {
  type: 'total',
  target: 48,
  starts: null,
  ends: '2027-02-28',
  today: '2026-12-08',
  weekStart: 1,
  editing: false,
  count: 0,
};
const cons: GuideInput = {
  ...total,
  type: 'consistency',
  target: 10,
  starts: '2027-01-04',
  ends: '2027-03-28',
};

describe('habitList', () => {
  it('lists one to three, then counts the rest', () => {
    expect(habitList(['A'], 'or')).toBe('A');
    expect(habitList(['A', 'B'], 'or')).toBe('A or B');
    expect(habitList(['A', 'B', 'C'], 'and')).toBe('A, B and C');
    expect(habitList(['A', 'B', 'C', 'D', 'E'], 'or')).toBe('A, B, C or 2 more');
  });
});

describe('readBack, Total', () => {
  it('reads the design examples', () => {
    expect(readBack(total, ['Workout'], 'workouts').lines).toEqual([
      'Every tick of Workout counts, from today to Sunday 28 February 2027. Aim: 48 workouts, about 4 a week.',
    ]);
    expect(readBack({ ...total, ends: null }, ['Workout', 'Run'], '').lines).toEqual([
      'Every tick of Workout and Run counts, from today. Aim: 48 ticks, no end date.',
    ]);
    expect(readBack({ ...total, editing: true, count: 10 }, ['Workout'], 'workouts').lines[0]).toBe(
      'Every tick of Workout counts, from the day it was linked to Sunday 28 February 2027. Aim: 48 workouts, about 3.2 a week from now.',
    );
  });

  it('leaves the Aim out while the target is not valid, and warns about no habit', () => {
    expect(readBack({ ...total, target: null }, ['Workout'], '').lines).toEqual([
      'Every tick of Workout counts, from today to Sunday 28 February 2027.',
    ]);
    expect(readBack({ ...total, target: null }, [], '').lines[0]).toMatch(/^Nothing feeds/);
  });

  it('drops the year on dates inside the current year', () => {
    expect(readBack({ ...total, ends: '2026-12-27' }, ['A'], 'x').lines[0]).toContain(
      'to Sunday 27 December. Aim',
    );
  });
});

describe('readBack, Consistency', () => {
  it('reads spare weeks, none to spare, and no end date', () => {
    expect(readBack(cons, ['Code for an hour', 'Run'], '').lines).toEqual([
      'A week counts when Code for an hour or Run hits its weekly target. Aim: 10 of the 12 weeks from 4 January 2027 to 28 March 2027: 2 weeks to spare.',
    ]);
    expect(readBack({ ...cons, target: 11 }, ['A'], '').lines[0]).toContain(': 1 week to spare.');
    expect(readBack({ ...cons, target: 12 }, ['A'], '').lines[0]).toContain(
      ': every week has to count.',
    );
    expect(
      readBack({ ...cons, starts: null, ends: null, target: 12 }, ['A', 'B'], '').lines[0],
    ).toBe('A week counts when A or B hits its weekly target. Aim: 12 weeks, no end date.');
  });

  it('warns, without blocking, when the dates hold fewer weeks', () => {
    expect(readBack({ ...cons, target: 14 }, ['Code for an hour'], '')).toEqual({
      lines: [
        'A week counts when Code for an hour hits its weekly target.',
        'Aim: 14 weeks, but 4 January 2027 to 28 March 2027 holds 12. Lower the target or move the end date.',
      ],
      warn: true,
    });
  });

  it('names a first or last week the dates cut short', () => {
    const first = readBack({ ...cons, starts: '2027-01-06' }, ['A'], '');
    expect(first.lines[0]).toContain('from 6 January 2027 to 28 March 2027: 2 weeks to spare.');
    expect(first.lines[1]).toBe(
      'The first week starts on a Wednesday, so it asks only for what fits in the days left.',
    );
    expect(readBack({ ...cons, ends: '2027-03-25' }, ['A'], '').lines[1]).toBe(
      'The last week ends on a Thursday, so it asks only for what fits in the days left.',
    );
    expect(
      readBack({ ...cons, starts: '2027-01-06', ends: '2027-03-25' }, ['A'], '').lines,
    ).toHaveLength(1);
  });

  it('leaves out what has no design: an end without a start, dates out of order', () => {
    expect(readBack({ ...cons, starts: null }, ['A'], '').lines).toEqual([
      'A week counts when A hits its weekly target.',
    ]);
    expect(readBack({ ...cons, ends: '2027-01-01' }, ['A'], '').lines).toHaveLength(1);
  });
});

describe('weeklyTargetText', () => {
  const v = (
    rule: 'daily' | 'times_per_week' | 'set_days',
    times: number | null,
    days: number[] | null,
  ) => [
    {
      id: '1',
      created_hlc: '1',
      effective_from: '2026-01-01',
      rule,
      times_per_week: times,
      days: days as never,
      deleted_at: null,
    } as never,
  ];
  it('says what makes the habit’s week count', () => {
    expect(weeklyTargetText(v('times_per_week', 4, null), '2026-12-08')).toBe(
      '4 times a week · its week counts at 4 ticks',
    );
    expect(weeklyTargetText(v('daily', null, null), '2026-12-08')).toBe(
      'Daily · its week counts at 7 ticks',
    );
    expect(weeklyTargetText(v('set_days', null, [1, 3, 5]), '2026-12-08')).toBe(
      'Mon, Wed, Fri · its week counts at all 3',
    );
    expect(weeklyTargetText(v('set_days', null, [2]), '2026-12-08')).toBe('Tue');
    expect(weeklyTargetText(v('times_per_week', 1, null), '2026-12-08')).toBe(
      '1 time a week · its week counts at 1 tick',
    );
  });
});
