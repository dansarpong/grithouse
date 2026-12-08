import { describe, expect, it } from 'vitest';
import { closedText, goalFacts, reachedText, ruleText, weekCells, weeksLabel } from './goal-detail';

const today = '2026-12-06';
const total = { type: 'total' as const, unit: null, starts_on: null, ends_on: '2027-02-28' };

describe('goal detail text', () => {
  it('writes the rule sentence', () => {
    expect(ruleText(total, [], today)).toBe('Each tick adds 1. Ends Sunday 28 February 2027.');
    expect(ruleText({ ...total, unit: 'workouts' }, [], today)).toMatch(/^Each tick adds 1\./);
    expect(ruleText({ ...total, ends_on: null }, [], today)).toBe('Each tick adds 1. No end date.');
    expect(ruleText({ ...total, type: 'consistency' }, ['Code'], today)).toMatch(
      /^A week counts when Code hits its weekly target\./,
    );
    expect(ruleText({ ...total, type: 'consistency' }, ['A', 'B'], today)).toMatch(/A or B hits/);
    expect(ruleText({ ...total, type: 'consistency' }, ['A', 'B', 'C'], today)).toMatch(
      /any habit that feeds it hits/,
    );
    expect(ruleText({ ...total, ends_on: '2026-11-28' }, [], today)).toMatch(/Ended Saturday/);
    expect(ruleText({ ...total, starts_on: '2027-01-04' }, [], today)).toMatch(
      /Starts Monday 4 January 2027\./,
    );
  });

  it('writes the closed sentence and the reached line', () => {
    expect(closedText({ type: 'total', status: 'achieved' }, '2026-12-06', 48, 48)).toBe(
      'Achieved Sunday 6 December 2026, at 48 of 48.',
    );
    expect(closedText({ type: 'consistency', status: 'dropped' }, '2026-12-03', 3, 8)).toBe(
      'Dropped Thursday 3 December 2026, at 3 of 8 weeks.',
    );
    expect(reachedText({ type: 'total', target: 48, unit: 'workouts' })).toBe(
      'You’ve reached your target of 48 workouts.',
    );
    expect(reachedText({ type: 'consistency', target: 12, unit: null })).toBe(
      'You’ve reached your target of 12 weeks.',
    );
    expect(reachedText({ type: 'total', target: 1, unit: null })).toBe(
      'You’ve reached your target of 1 tick.',
    );
    expect(reachedText({ type: 'total', target: 1, unit: 'workouts' })).toBe(
      'You’ve reached your target of 1 workouts.',
    );
    expect(reachedText({ type: 'total', target: 48, unit: null })).toBe(
      'You’ve reached your target of 48 ticks.',
    );
  });

  it('gives the facts for each case', () => {
    const g = { type: 'total' as const, target: 48, starts_on: null, ends_on: '2027-02-28' };
    expect(goalFacts(g, 0, today, today)).toEqual([
      ['To go', '48'],
      ['Weeks left', '12'],
      ['Pace needed', '4 a week'],
    ]);
    expect(goalFacts({ ...g, ends_on: null }, 19, '2026-12-06', '2026-10-05')).toEqual([
      ['To go', '29'],
      ['Running', '9 weeks'],
      ['Average', '2.1 a week'],
    ]);
    expect(goalFacts({ ...g, ends_on: '2026-12-10' }, 44, today, today)).toEqual([
      ['To go', '4'],
      ['Weeks left', 'This week'],
      ['Pace needed', '4 this week'],
    ]);
    expect(goalFacts({ ...g, ends_on: '2026-11-28' }, 42, today, today)).toEqual([
      ['To go', '6'],
      ['Ended', 'Sat 28 Nov'],
    ]);
    const c = { type: 'consistency' as const, target: 12, starts_on: null, ends_on: '2027-02-28' };
    expect(goalFacts(c, 5, today, today)).toEqual([
      ['To go', '7 weeks'],
      ['Weeks left', '12'],
      ['Spare weeks', '5'],
    ]);
    expect(goalFacts({ ...c, ends_on: '2026-12-20' }, 5, today, today)[2]).toEqual([
      'Spare weeks',
      'None',
    ]);
    expect(goalFacts({ ...c, ends_on: null }, 5, '2026-12-06', '2026-10-05')[2]).toEqual([
      'Counted',
      '5 of 9 weeks',
    ]);
    const s = { ...g, starts_on: '2027-01-04' };
    expect(goalFacts(s, 0, today, today)[0]).toEqual(['Starts in', '5 weeks']);
    expect(goalFacts({ ...s, ends_on: null }, 0, today, today)).toEqual([
      ['Starts in', '5 weeks'],
      ['Target', '48'],
    ]);
  });

  it('lays out the weeks grid', () => {
    const cells = weekCells(
      { target: 4, ends_on: null },
      new Set(['2026-11-16', '2026-12-07']),
      '2026-11-16',
      today,
      1,
    );
    expect(cells).toEqual(['hit', 'open', 'now', 'ahead']);
    expect(weeksLabel(cells, 4)).toBe(
      '1 of 4 weeks counted so far; this week not yet; 1 week ahead.',
    );
  });
});
