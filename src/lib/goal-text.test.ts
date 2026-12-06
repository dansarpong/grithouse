import { describe, expect, it } from 'vitest';
import { checklistSub, countText, goalMeta, tickEffect, unitText } from './goal-text';

const fit = { id: 'g1', name: 'Get fit by March', type: 'total' as const, target: 48 };
const ship = { id: 'g2', name: 'Ship GritHouse', type: 'consistency' as const, target: 12 };
const week = (done: number, target: number) => ({ done, target, hit: done >= target });

describe('goal text', () => {
  it('writes counts as 19/48 and 5/12 wks', () => {
    expect(countText(fit, 19)).toBe('19/48');
    expect(countText(ship, 5)).toBe('5/12 wks');
    expect(checklistSub(fit, 19)).toBe('Total · 19/48');
    expect(checklistSub(ship, 2)).toBe('Consistency · 2/12 wks');
  });

  const c = (goal: typeof fit | typeof ship, before: number, after: number, counts = true) => ({
    goal,
    before,
    after,
    counts,
  });

  it('says what a tick moved', () => {
    expect(tickEffect('Workout', week(2, 3), [c(fit, 19, 20)])).toEqual({
      title: 'Workout done',
      line: '+1 → Get fit by March · 20/48',
      hot: ['g1'],
    });
    expect(tickEffect('Code for an hour', week(4, 4), [c(ship, 5, 6)])).toEqual({
      title: 'Weekly target hit',
      line: 'Code for an hour → Ship GritHouse · 6/12 wks',
      hot: ['g2'],
    });
  });

  it('titles the biggest event and names a back-dated day', () => {
    expect(tickEffect('Workout', week(3, 3), [c(fit, 19, 20)]).title).toBe('Weekly target hit');
    expect(tickEffect('Workout', week(1, 3), [c(fit, 47, 48)])).toMatchObject({
      title: 'Target reached',
      line: '+1 → Get fit by March · 48/48',
    });
    expect(tickEffect('Workout', week(1, 3), [c(fit, 19, 20)], 'Thursday').title).toBe(
      'Workout done for Thursday',
    );
  });

  it('adds and N more, and names only the first counting goal', () => {
    expect(tickEffect('Workout', week(3, 3), [c(fit, 19, 20), c(ship, 5, 6)])).toMatchObject({
      line: '+1 → Get fit by March · 20/48 · and 1 more',
    });
    expect(tickEffect('Workout', week(1, 3), [c(fit, 19, 19, false), c(ship, 5, 6)]).line).toBe(
      'Workout → Ship GritHouse · 6/12 wks',
    );
  });

  it('says the week already counts', () => {
    expect(tickEffect('Code', week(4, 4), [c(ship, 6, 6)])).toEqual({
      title: 'Weekly target hit',
      line: 'Ship GritHouse · this week already counts · 6/12 wks',
      hot: [],
    });
  });

  it('shows the week while a consistency goal has not moved', () => {
    expect(tickEffect('Read', week(4, 5), [c(ship, 5, 5)])).toEqual({
      title: 'Read done',
      line: '4 of 5 this week → Ship GritHouse',
      hot: [],
    });
  });

  it('shows the week when nothing counts the day, and the chip line when unlinked', () => {
    expect(tickEffect('Read', week(4, 5), [c(fit, 19, 19, false)]).line).toBe('4 of 5 this week');
    expect(tickEffect('Stretch', week(5, 7), [])).toEqual({
      title: 'Stretch done',
      line: 'Not counting towards a goal yet',
      hot: [],
    });
  });

  it('writes the goals list meta line and unit', () => {
    const g = {
      type: 'total' as const,
      status: 'in_progress' as const,
      starts_on: null,
      ends_on: null,
      achieved_on: null,
      field_hlc: {},
    };
    expect(goalMeta(g, '2026-12-06')).toBe('Total · no end date');
    expect(goalMeta({ ...g, ends_on: '2027-02-28' }, '2026-12-06')).toBe(
      'Total · ends 28 Feb 2027',
    );
    expect(goalMeta({ ...g, ends_on: '2026-11-28' }, '2026-12-06')).toBe(
      'Total · ended 28 Nov 2026',
    );
    expect(goalMeta({ ...g, starts_on: '2027-01-04', ends_on: '2027-02-28' }, '2026-12-06')).toBe(
      'Total · starts 4 Jan 2027',
    );
    expect(
      goalMeta(
        { ...g, type: 'consistency', status: 'achieved', achieved_on: '2026-12-06' },
        '2026-12-07',
      ),
    ).toBe('Consistency · achieved 6 Dec 2026');
    expect(unitText({ type: 'total', unit: 'workouts' })).toBe('workouts');
    expect(unitText({ type: 'total', unit: null })).toBe('ticks');
    expect(unitText({ type: 'consistency', unit: 'x' })).toBe('weeks');
  });
});
