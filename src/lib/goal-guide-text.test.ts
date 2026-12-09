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
      'Every tick of Workout counts, from today to 28 February 2027. Aim: 48 workouts, about 4 a week.',
    ]);
    expect(readBack({ ...total, ends: null }, ['Workout', 'Run'], '').lines).toEqual([
      'Every tick of Workout and Run counts, from today. Aim: 48 ticks, no end date.',
    ]);
    expect(readBack({ ...total, editing: true, count: 10 }, ['Workout'], 'workouts').lines[0]).toBe(
      'Every tick of Workout counts, from the day it was linked to 28 February 2027. Aim: 48 workouts, about 3.2 a week from now.',
    );
  });

  it('leaves the Aim out while the target is not valid, and warns about no habit', () => {
    expect(readBack({ ...total, target: null }, ['Workout'], '').lines).toEqual([
      'Every tick of Workout counts, from today to 28 February 2027.',
    ]);
    expect(readBack({ ...total, target: null }, [], '').lines[0]).toMatch(/^Nothing feeds/);
  });

  it('names day, month and year, never a weekday, the current year included', () => {
    expect(readBack({ ...total, ends: '2026-12-27' }, ['A'], 'x').lines[0]).toContain(
      'to 27 December 2026. Aim',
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

  it('names a first or last week the dates cut short, or both', () => {
    const first = readBack({ ...cons, starts: '2027-01-06' }, ['A'], '');
    expect(first.lines[0]).toContain('from 6 January 2027 to 28 March 2027: 2 weeks to spare.');
    expect(first.lines[1]).toBe(
      'The first week starts on a Wednesday, so it asks only for what fits in the days left.',
    );
    expect(readBack({ ...cons, ends: '2027-03-25' }, ['A'], '').lines[1]).toBe(
      'The last week ends on a Thursday, so it asks only for what fits in the days up to then.',
    );
    const both = readBack({ ...cons, starts: '2027-01-06', ends: '2027-03-25' }, ['A'], '');
    expect(both.lines).toHaveLength(2);
    expect(both.lines[1]).toBe(
      'The first week starts on a Wednesday and the last ends on a Thursday, so each asks only for what fits in its days.',
    );
    expect(both.warn).toBe(false);
  });

  it('puts the warning after the cut-week line', () => {
    expect(readBack({ ...cons, starts: '2027-01-06', target: 14 }, ['A'], '')).toEqual({
      lines: [
        'A week counts when A hits its weekly target.',
        'The first week starts on a Wednesday, so it asks only for what fits in the days left.',
        'Aim: 14 weeks, but 6 January 2027 to 28 March 2027 holds 12. Lower the target or move the end date.',
      ],
      warn: true,
    });
  });

  it('shows the cut-week line with a start and no end', () => {
    expect(readBack({ ...cons, starts: '2027-01-06', ends: null }, ['A'], '').lines).toEqual([
      'A week counts when A hits its weekly target. Aim: 10 weeks, no end date.',
      'The first week starts on a Wednesday, so it asks only for what fits in the days left.',
    ]);
  });

  it('counts from this week when there is an end and no start', () => {
    expect(readBack({ ...cons, starts: null, ends: '2027-03-28' }, ['A'], '').lines).toEqual([
      'A week counts when A hits its weekly target. Aim: 10 of the 16 weeks from this week to 28 March 2027: 6 weeks to spare.',
    ]);
  });

  it('switches to the goal page facts once something counted', () => {
    expect(
      readBack({ ...cons, starts: null, ends: '2027-03-28', editing: true, count: 4 }, ['A'], '')
        .lines,
    ).toEqual([
      'A week counts when A hits its weekly target. Aim: 10 weeks. 4 counted so far and 16 weeks left to 28 March 2027: 10 weeks to spare.',
    ]);
  });

  it('reads one-week goals in the singular', () => {
    const one = { ...cons, starts: '2027-01-04', ends: '2027-01-10', target: 1 };
    expect(readBack(one, ['Run'], '').lines).toEqual([
      'A week counts when Run hits its weekly target. Aim: the one week from 4 January 2027 to 10 January 2027, so it has to count.',
    ]);
    expect(readBack({ ...one, target: 2 }, ['Run'], '')).toEqual({
      lines: [
        'A week counts when Run hits its weekly target.',
        'Aim: 2 weeks, but 4 January 2027 to 10 January 2027 holds 1 week. Lower the target or move the end date.',
      ],
      warn: true,
    });
  });

  it('keeps the Aim after the no-habit sentence and uses thousands separators', () => {
    expect(readBack({ ...total, target: 48, ends: '2027-02-28' }, [], 'workouts').lines[0]).toMatch(
      /^Nothing feeds this goal yet.* Aim: 48 workouts, about 4 a week\.$/,
    );
    expect(readBack({ ...total, target: 1000000, ends: null }, ['Workout'], '').lines).toEqual([
      'Every tick of Workout counts, from today. Aim: 1,000,000 ticks, no end date.',
    ]);
  });

  it('leaves out the dates and the Aim when they can’t work', () => {
    expect(readBack({ ...cons, ends: '2027-01-01' }, ['A'], '').lines).toEqual([
      'A week counts when A hits its weekly target.',
    ]);
    expect(readBack({ ...cons, datesBad: true }, ['A'], '').lines).toEqual([
      'A week counts when A hits its weekly target.',
    ]);
    expect(
      readBack({ ...total, starts: '2027-03-01', ends: '2027-01-01' }, ['A'], '').lines,
    ).toEqual(['Every tick of A counts.']);
  });
});

describe('readBack, Consistency with no start (#113)', () => {
  const noStart = { ...cons, starts: null, ends: '2027-03-28', today: '2026-12-08' };
  const lead = 'A week counts when A hits its weekly target.';
  it('reads an end that has passed with the warning', () => {
    expect(readBack({ ...noStart, ends: '2026-11-28' }, ['A'], '')).toEqual({
      lines: [
        `${lead} Aim: 10 weeks, to 28 November 2026.`,
        'The last week ends on a Saturday, so it asks only for what fits in the days up to then.',
        'The end date has passed, so nothing more will count. Move it, or leave it to keep the goal as it ended.',
      ],
      warn: true,
    });
  });
  it('warns when the target is more than the weeks from this week', () => {
    expect(readBack({ ...noStart, target: 20 }, ['A'], '')).toEqual({
      lines: [
        lead,
        'Aim: 20 weeks, but this week to 28 March 2027 holds 16. Lower the target or move the end date.',
      ],
      warn: true,
    });
  });
  it('reads a one-week goal from this week', () => {
    expect(
      readBack({ ...noStart, target: 1, ends: '2026-12-13', today: '2026-12-08' }, ['A'], '').lines,
    ).toEqual([
      `${lead} Aim: the one week from this week to 13 December 2026, so it has to count.`,
    ]);
  });
  it('says what counted when editing: reached, on track, or short', () => {
    const editing = { ...noStart, editing: true };
    expect(readBack({ ...editing, count: 11 }, ['A'], '').lines).toEqual([
      `${lead} Aim: 10 weeks; 11 counted already.`,
    ]);
    expect(readBack({ ...editing, count: 4 }, ['A'], '').lines[0]).toBe(
      `${lead} Aim: 10 weeks. 4 counted so far and 16 weeks left to 28 March 2027: 10 weeks to spare.`,
    );
    expect(readBack({ ...editing, count: 4, target: 30 }, ['A'], '').lines[0]).toBe(
      `${lead} Aim: 30 weeks. 4 counted so far and 16 weeks left to 28 March 2027: 10 weeks short.`,
    );
  });
  it('puts the reached Aim before the end-passed warning', () => {
    expect(
      readBack({ ...noStart, ends: '2026-11-28', editing: true, count: 12 }, ['A'], ''),
    ).toEqual({
      lines: [
        `${lead} Aim: 10 weeks; 12 counted already.`,
        'The last week ends on a Saturday, so it asks only for what fits in the days up to then.',
        'The end date has passed, so nothing more will count. Move it, or leave it to keep the goal as it ended.',
      ],
      warn: true,
    });
  });
  it('keeps the cut-week line while the Target is not valid', () => {
    expect(readBack({ ...noStart, ends: '2027-03-25', target: null }, ['A'], '').lines).toEqual([
      lead,
      'The last week ends on a Thursday, so it asks only for what fits in the days up to then.',
    ]);
  });
});

describe('readBack, Total with dates', () => {
  it('reads a start, with or without an end', () => {
    expect(
      readBack({ ...total, starts: '2027-01-04', ends: '2027-03-28' }, ['Workout'], 'workouts')
        .lines,
    ).toEqual([
      'Every tick of Workout counts, from 4 January 2027 to 28 March 2027. Aim: 48 workouts, about 4 a week.',
    ]);
    expect(
      readBack({ ...total, starts: '2027-01-04', ends: null }, ['Workout'], 'workouts').lines,
    ).toEqual([
      'Every tick of Workout counts, from 4 January 2027. Aim: 48 workouts, no end date.',
    ]);
  });

  it('ends the Aim at the target, with a warning, once the end date has passed', () => {
    expect(readBack({ ...total, ends: '2026-11-28' }, ['Workout'], 'workouts')).toEqual({
      lines: [
        'Every tick of Workout counts, from today to 28 November 2026. Aim: 48 workouts.',
        'The end date has passed, so nothing more will count. Move it, or leave it to keep the goal as it ended.',
      ],
      warn: true,
    });
  });

  it('says what counted when the target is already reached', () => {
    expect(readBack({ ...total, editing: true, count: 50 }, ['Workout'], 'workouts').lines).toEqual(
      [
        'Every tick of Workout counts, from the day it was linked to 28 February 2027. Aim: 48 workouts; 50 counted already.',
      ],
    );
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
    expect(weeklyTargetText(v('set_days', null, [2]), '2026-12-08')).toBe(
      'Tue · its week counts when that day is ticked',
    );
    expect(weeklyTargetText(v('times_per_week', 1, null), '2026-12-08')).toBe(
      '1 time a week · its week counts at 1 tick',
    );
  });
});
