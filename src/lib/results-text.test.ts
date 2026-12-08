import { describe, expect, it } from 'vitest';
import type { GoalShift, WeekResults } from '../core/results';
import { moodNote, shiftSentences, summaryText, weekTitle } from './results-text';

const shift = (n: number, habits = ['Workout']): GoalShift => ({
  goalId: `g${n}`,
  goal: `Goal ${n}`,
  habits,
  from: n,
  to: n + 1,
});
const res = (over: Partial<WeekResults>) =>
  ({ rows: [], linked: 0, linkedHit: 0, shifts: [], ...over }) as unknown as WeekResults;
const row = (hit: boolean) => ({ hit });

describe('results text', () => {
  it('titles weeks', () => {
    expect([0, 1, 2, 5].map(weekTitle)).toEqual([
      'This week',
      'Last week',
      '2 weeks ago',
      '5 weeks ago',
    ]);
  });
  it('joins habit names and caps the goal sentences at three', () => {
    expect(shiftSentences([shift(1, ['Workout', 'Stretch', 'Run'])])).toEqual([
      'Workout, Stretch and Run moved Goal 1 from 1 to 2.',
    ]);
    expect(shiftSentences([shift(1, ['A', 'B'])])[0]).toBe('A and B moved Goal 1 from 1 to 2.');
    expect(shiftSentences([1, 2, 3, 4, 5].map((n) => shift(n))).slice(3)).toEqual([
      '2 more goals moved.',
    ]);
    expect(shiftSentences([1, 2, 3, 4].map((n) => shift(n))).slice(3)).toEqual([
      '1 more goal moved.',
    ]);
  });
  it('labels the summary by whether every linked habit hit', () => {
    expect(summaryText(res({ linked: 1, linkedHit: 1 }))).toEqual({
      label: 'A goal-consistent week',
      sentence: 'linked habit hit its weekly target.',
    });
    expect(summaryText(res({ linked: 4, linkedHit: 3 }))).toMatchObject({
      label: 'Linked habits',
      sentence: 'linked habits hit their weekly target.',
    });
  });
  it('counts every habit under "Your week" when none is linked, with no goal sentence', () => {
    const r = res({ rows: [row(true), row(false)] as never, shifts: [shift(1)] });
    expect(summaryText(r)).toEqual({
      label: 'Your week',
      sentence: 'habits hit their weekly target.',
    });
  });
  it('words the mood note', () => {
    expect(moodNote({ moodAverage: '3.8', moodNearest: 4 })).toBe('Average 3.8 (Good).');
    expect(moodNote({ moodAverage: null, moodNearest: null })).toBe('No mood logged this week.');
  });
});
