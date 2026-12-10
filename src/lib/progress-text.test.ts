import { describe, expect, it } from 'vitest';
import {
  closestLine,
  earnedDate,
  earnedDay,
  earnedLong,
  partText,
  progressLine,
  questKicker,
  questTitle,
  questWeekLabel,
} from './progress-text';

describe('dates', () => {
  it('writes a tile date, and the year only outside this one', () => {
    expect(earnedDate('2026-12-06', '2026-12-09')).toBe('6 Dec');
    expect(earnedDate('2025-12-06', '2026-12-09')).toBe('6 Dec 2025');
    expect(earnedDay('2026-12-06', '2026-12-09')).toBe('Sun 6 Dec');
    expect(earnedLong('2026-12-06', '2026-12-09')).toBe('6 December');
  });

  it('writes a week without a number', () => {
    expect(questWeekLabel('2026-12-07')).toBe('7–13 Dec');
    expect(questWeekLabel('2026-12-28')).toBe('28 Dec – 3 Jan');
    expect(questWeekLabel('2026-11-30')).toBe('30 Nov – 6 Dec');
    expect(questWeekLabel('2026-12-13', 1)).toBe('13 Dec');
    expect(questKicker('2026-12-13', 1)).toBe('13 Dec · ends today');
    expect(questKicker('2026-12-07')).toBe('7–13 Dec · ends Sunday');
    expect(questKicker('2026-12-05', 7)).toBe('5–11 Dec · ends Friday');
    expect(questKicker('2026-12-07', 5)).toBe('7–11 Dec · ends Friday');
  });
});

describe('quest words', () => {
  const q = { habitName: 'Workout', areaName: 'Craft', habitDays: 3, journalDays: 5, parts: [] };
  it('titles are plain sentences', () => {
    expect(questTitle({ ...q, key: 'pair' })).toBe('Workout 3 days and journal 5 days');
    expect(questTitle({ ...q, key: 'area' })).toBe('Hit every Craft target');
    expect(questTitle({ ...q, key: 'habit', habitName: 'Read 20 pages', habitDays: 5 })).toBe(
      'Read 20 pages on 5 days',
    );
    expect(questTitle({ ...q, key: 'mood' })).toBe('Log mood on 7 days');
    expect(questTitle({ ...q, key: 'tasks' })).toBe('Finish 5 tasks');
  });

  it('counts are singular at 1 (#225)', () => {
    const one = { ...q, habitDays: 1, journalDays: 1, parts: [{ of: 1 } as never] };
    expect(questTitle({ ...one, key: 'pair' })).toBe('Workout 1 day and journal 1 day');
    expect(questTitle({ ...one, key: 'habit' })).toBe('Workout on 1 day');
    expect(questTitle({ ...one, key: 'mood' })).toBe('Log mood on 1 day');
    expect(questTitle({ ...one, key: 'tasks' })).toBe('Finish 1 task');
    const p = { name: 'Workout', habitId: 'h', done: 1, of: 1, cant: false };
    expect(partText({ ...p, kind: 'days' }).right).toBe('1 of 1 day');
  });

  it('part rows keep the unit plural and say what cannot be reached', () => {
    const p = { name: 'Workout', habitId: 'h', done: 1, of: 3, cant: false };
    expect(partText({ ...p, kind: 'days' })).toEqual({ name: 'Workout', right: '1 of 3 days' });
    expect(partText({ ...p, kind: 'target', done: 3, of: 4 })).toEqual({
      name: 'Workout',
      right: '3 of 4 this week',
    });
    expect(partText({ ...p, kind: 'target', done: 4, of: 4 }).right).toBe('Target hit');
    expect(partText({ ...p, kind: 'days', done: 3, of: 3 }).right).toBe('3 of 3 days');
    expect(partText({ ...p, kind: 'tasks', name: 'Tasks', done: 2, of: 5 })).toEqual({
      name: 'Tasks',
      right: '2 of 5 done',
    });
    expect(partText({ ...p, kind: 'journal', cant: true }).right).toBe(
      'Can’t be reached this week',
    );
  });
});

describe('tile words', () => {
  it('reads Not yet, a count, the habit and weeks', () => {
    const per = { unit: 'day', of: 100, perHabit: true } as const;
    expect(progressLine(per, { now: 0 }, null)).toBe('Not yet');
    expect(progressLine(per, { now: 61 }, 'Workout')).toBe('61 of 100 · Workout');
    expect(progressLine({ unit: 'week', of: 4, perHabit: false }, { now: 2 }, null)).toBe(
      '2 of 4 weeks',
    );
    expect(progressLine({ unit: 'review', of: 12, perHabit: false }, { now: 9 }, null)).toBe(
      '9 of 12',
    );
    expect(progressLine({ unit: 'tick', of: 1000, perHabit: false }, { now: 81 }, null)).toBe(
      '81 of 1,000',
    );
    expect(closestLine('Workout', 61, 100)).toBe('Workout is closest: 61 of 100 days.');
  });
});
