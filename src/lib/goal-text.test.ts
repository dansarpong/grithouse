import { describe, expect, it } from 'vitest';
import { checklistSub, goalMeta, listCount } from './goal-figure';
import { countText, tickEffect, unitText } from './goal-text';

const fit = { id: 'g1', name: 'Get fit by March', type: 'total' as const, target: 48 };
const ship = { id: 'g2', name: 'Ship GritHouse', type: 'consistency' as const, target: 12 };
const ship1 = { type: 'consistency' as const, target: 1 };
const week = (done: number, target: number, hit = done === target) => ({ done, target, hit });

describe('goal text', () => {
  it('writes counts as 19/48 and 5/12 wks', () => {
    expect(countText(fit, 19)).toBe('19/48');
    expect(countText(ship, 5)).toBe('5/12 wks');
    expect(checklistSub(fit, 19)).toBe('Total · 19/48');
    expect(checklistSub(ship, 2)).toBe('Consistency · 2/12 wks');
  });

  const c = (
    goal: typeof fit | typeof ship,
    before: number,
    after: number,
    counts = true,
    weekBefore = after > before ? false : after > 0,
    weekAfter = after > 0,
  ) => ({ goal, before, after, counts, weekBefore, weekAfter });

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
    expect(tickEffect('Workout', week(3, 3), [c(fit, 19, 19, false), c(ship, 5, 6)]).line).toBe(
      'Workout → Ship GritHouse · 6/12 wks',
    );
  });

  it('a week cut short that counts now reads +1, with the habit done', () => {
    expect(tickEffect('Read 20 pages', week(1, 8, false), [c(ship, 0, 1)])).toMatchObject({
      title: 'Read 20 pages done',
      line: '+1 → Ship GritHouse · 1/12 wks',
    });
  });

  it('shows the goal’s view of the week, and when none is left', () => {
    const w = (weekGoal: { done: number; target: number; endCut?: boolean } | null) => ({
      ...c(ship, 0, 0, true, false, false),
      weekGoal,
    });
    expect(tickEffect('Gym', week(1, 3, false), [w({ done: 1, target: 2 })]).line).toBe(
      '1 of 2 this week → Ship GritHouse',
    );
    expect(tickEffect('Train', week(3, 3), [w({ done: 1, target: 3 })])).toMatchObject({
      title: 'Weekly target hit',
      line: '1 of 3 this week → Ship GritHouse',
    });
    expect(
      tickEffect('Gym', week(1, 3, false), [w({ done: 0, target: 0, endCut: true })]).line,
    ).toBe('No due day before it ends → Ship GritHouse');
    expect(tickEffect('Gym', week(1, 3, false), [w({ done: 0, target: 0 })]).line).toBe(
      'Counts from next week → Ship GritHouse',
    );
    expect(tickEffect('Gym', week(1, 3, false), [w(null)]).line).toBe(
      'Counts from next week → Ship GritHouse',
    );
  });

  it('says the week already counts, even on a tick past the habit’s own target', () => {
    expect(tickEffect('Code', week(5, 4, false), [c(ship, 6, 6)]).line).toBe(
      'Ship GritHouse · this week already counts · 6/12 wks',
    );
    expect(tickEffect('Train', week(4, 4), [c(ship, 0, 0, true, false, false)]).line).toBe(
      '4 of 4 this week → Ship GritHouse',
    );
    expect(tickEffect('Workout', week(1, 3), [c(fit, 48, 49)]).title).toBe('Workout done');
    expect(tickEffect('Code', week(4, 4), [c(ship, 6, 6)])).toEqual({
      title: 'Weekly target hit',
      line: 'Ship GritHouse · this week already counts · 6/12 wks',
      hot: [],
    });
  });

  it('shows the week while a consistency goal has not moved', () => {
    expect(tickEffect('Read', week(4, 5), [c(ship, 5, 5, true, false, false)])).toEqual({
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
    expect(goalMeta(g, '2026-12-06', 'Health')).toBe('Health · Total · no end date');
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
    expect(unitText({ type: 'total', unit: 'workouts' }, 1)).toBe('workouts');
    expect(unitText({ type: 'total', unit: null }, 1)).toBe('tick');
    expect(unitText({ type: 'total', unit: null }, 48)).toBe('ticks');
    expect(unitText({ type: 'consistency', unit: 'x' }, 1)).toBe('week');
    expect(unitText({ type: 'consistency', unit: 'x' }, 12)).toBe('weeks');
    expect(countText(ship1, 1)).toBe('1/1 wk');
    expect(listCount(ship1, 1, 'in_progress')).toBe('1 / 1 wk');
  });
});

describe('tick toast for Run and Mixed goals (M11)', () => {
  const run = { id: 'r', name: 'Meditate 30 days', type: 'streak' as const, target: 30 };
  const mix = { id: 'm', name: 'Launch', type: 'mixed' as const, target: 100 };
  const change = (goal: typeof run | typeof mix, before: number, after: number) => ({
    goal,
    before,
    after,
    counts: true,
  });

  it('names the day of the run once it grew, else it is the habit’s plain toast', () => {
    const grew = tickEffect('Meditate', week(1, 7), [change(run, 3, 4)]);
    expect(grew.title).toBe('Day 4 in a row → Meditate 30 days · 4/30');
    expect(grew.line).toBe('');
    expect(grew.hot).toEqual(['r']);
    const plain = tickEffect('Meditate', week(1, 7), [change(run, 3, 3)]);
    expect(plain.title).toBe('Meditate done');
    expect(plain.line).toBe('1 of 7 this week');
  });

  it('shows the percent a Mixed goal gained, or only where it stands', () => {
    expect(tickEffect('Code', week(1, 4), [change(mix, 42, 44)]).title).toBe('+2% → Launch · 44%');
    expect(tickEffect('Code', week(1, 4), [change(mix, 44, 44)]).title).toBe('→ Launch · 44%');
  });
});
