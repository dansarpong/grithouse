import { describe, expect, it } from 'vitest';
import type { CheckinEvent, ScheduleVersion } from './habits';
import type { GoalMove } from './goals';
import {
  lastWeekOf,
  openWeekOf,
  resultsRange,
  reviewable,
  weekResults,
  weeksAgo,
  type ResultsInput,
} from './results';

// 2026-11-23 is a Monday.
const MON = '2026-11-23';
const day = (n: number) => {
  const d = new Date(Date.UTC(2026, 10, 23 + n));
  return d.toISOString().slice(0, 10);
};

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

const add = (habit_id: string, n: number): CheckinEvent => ({
  id: `${habit_id}${n}`,
  habit_id,
  local_date: day(n),
  action: 'add',
  created_hlc: `0${n}`,
  deleted_at: null,
});

const goal = (id: string, extra = {}) => ({
  id,
  name: `Goal ${id}`,
  type: 'total' as const,
  target: 48,
  starts_on: null,
  ends_on: null,
  status: 'in_progress' as const,
  achieved_on: null,
  field_hlc: {},
  ...extra,
});
const link = (habit_id: string, goal_id: string, extra = {}) => ({
  id: `${habit_id}${goal_id}`,
  habit_id,
  goal_id,
  linked_on: '2026-01-01',
  unlinked_on: null,
  deleted_at: null,
  created_hlc: '1',
  ...extra,
});
const move = (habit_id: string, n: number, total: number): GoalMove => ({
  date: day(n),
  habit_id,
  total,
  loggedOn: null,
  week: null,
  weekDone: null,
  weekTarget: null,
  partFrom: null,
  partTo: null,
});

function input(over: Partial<ResultsInput> = {}): ResultsInput {
  return {
    week: MON,
    weekStart: 1,
    today: day(10),
    habits: [
      { id: 'a', name: 'Workout', color: 'clay', archived: false, archivedOn: null },
      { id: 'b', name: 'Read', color: 'plum', archived: false, archivedOn: null },
    ],
    schedulesOf: (id) => [
      id === 'a' ? sched('times_per_week', { times_per_week: 3 }) : sched('daily'),
    ],
    checkins: [add('a', 0), add('a', 2), add('a', 4), add('b', 1), add('b', 2)],
    links: [link('a', 'g')],
    goals: [goal('g')],
    movesOf: () => [],
    moods: {},
    ...over,
  };
}

describe('range', () => {
  it('finds the week before the current one', () => {
    expect(lastWeekOf('2026-12-06')).toBe('2026-11-23');
    expect(lastWeekOf('2026-12-07')).toBe('2026-11-30');
    expect(lastWeekOf('2026-12-06', 7)).toBe('2026-11-29');
  });
  it('opens on the week ending today on a Sunday, otherwise on the last week', () => {
    expect(openWeekOf('2026-12-06')).toBe('2026-11-30');
    expect(openWeekOf('2026-12-07')).toBe('2026-11-30');
    expect(openWeekOf('2026-12-12')).toBe('2026-11-30');
    expect(openWeekOf('2026-12-13')).toBe('2026-12-07');
    expect(openWeekOf('2026-12-12', 7)).toBe('2026-12-06');
    expect(openWeekOf('2026-12-06', 7)).toBe('2026-11-29');
  });
  it('counts weeks back from the week containing today', () => {
    expect(weeksAgo('2026-11-30', '2026-12-06')).toBe(0);
    expect(weeksAgo('2026-11-23', '2026-12-06')).toBe(1);
    expect(weeksAgo('2026-11-30', '2026-12-07')).toBe(1);
    expect(weeksAgo('2026-11-09', '2026-12-07')).toBe(4);
  });
  it('lets a week be reviewed from its last day through the next 6', () => {
    expect(reviewable('2026-11-30', '2026-12-05')).toBe(false);
    expect(reviewable('2026-11-30', '2026-12-06')).toBe(true);
    expect(reviewable('2026-11-30', '2026-12-12')).toBe(true);
    expect(reviewable('2026-11-30', '2026-12-13')).toBe(false);
  });
  it('has no weeks until the first habit has reached the week Results opens on', () => {
    expect(resultsRange(null, '2026-12-06')).toBeNull();
    expect(resultsRange('2026-12-07', '2026-12-06')).toBeNull();
    expect(resultsRange('2026-12-01', '2026-12-06')).toEqual({
      first: '2026-11-30',
      last: '2026-11-30',
    });
    expect(resultsRange('2026-11-04', '2026-12-07')).toEqual({
      first: '2026-11-02',
      last: '2026-11-30',
    });
  });
});

describe('weekResults', () => {
  it('lists each habit with days, target and whether it hit', () => {
    const r = weekResults(input());
    expect(r.rows).toEqual([
      { id: 'a', name: 'Workout', color: 'clay', goal: 'Goal g', days: 3, target: 3, hit: true },
      { id: 'b', name: 'Read', color: 'plum', goal: null, days: 2, target: 7, hit: false },
    ]);
  });

  it('counts linked habits and how many hit', () => {
    const r = weekResults(
      input({
        links: [link('a', 'g'), link('b', 'g')],
        checkins: [add('a', 0), add('a', 1), add('a', 2)],
      }),
    );
    expect(r.linked).toBe(2);
    expect(r.linkedHit).toBe(1);
  });

  it('counts a link only on the days it was in force inside the goal dates', () => {
    const unlinked = weekResults(input({ links: [link('a', 'g', { unlinked_on: MON })] }));
    expect(unlinked.rows[0]!.goal).toBeNull();
    const later = weekResults(input({ links: [link('a', 'g', { linked_on: day(7) })] }));
    expect(later.rows[0]!.goal).toBeNull();
    const ended = weekResults(input({ goals: [goal('g', { ends_on: day(-1) })] }));
    expect(ended.rows[0]!.goal).toBeNull();
    const midweek = weekResults(input({ links: [link('a', 'g', { linked_on: day(6) })] }));
    expect(midweek.rows[0]!.goal).toBe('Goal g');
  });

  it('names the goal linked first', () => {
    const r = weekResults(
      input({
        goals: [goal('g'), goal('h')],
        links: [link('a', 'h', { created_hlc: '1' }), link('a', 'g', { created_hlc: '2' })],
      }),
    );
    expect(r.rows[0]!.goal).toBe('Goal h');
  });

  it('judges the week by the schedule in force then', () => {
    const r = weekResults(
      input({
        schedulesOf: () => [
          sched('times_per_week', { id: 'x', times_per_week: 2 }),
          sched('times_per_week', { id: 'y', times_per_week: 5, effective_from: day(7) }),
        ],
      }),
    );
    expect(r.rows[0]!.target).toBe(2);
  });

  it('leaves out a habit with no schedule yet and one archived before the week, keeps one archived later', () => {
    const r = weekResults(
      input({
        schedulesOf: (id) =>
          id === 'a' ? [sched('daily', { effective_from: day(8) })] : [sched('daily')],
        habits: [
          { id: 'a', name: 'Workout', color: 'clay', archived: false, archivedOn: null },
          { id: 'b', name: 'Read', color: 'plum', archived: true, archivedOn: day(20) },
          { id: 'c', name: 'Old', color: 'plum', archived: true, archivedOn: day(-1) },
        ],
        checkins: [add('b', 0)],
      }),
    );
    expect(r.rows.map((x) => x.id)).toEqual(['b']);
  });

  it('keeps an archived habit that ran in the week even when nothing was ticked', () => {
    const r = weekResults(
      input({
        habits: [{ id: 'b', name: 'Read', color: 'plum', archived: true, archivedOn: day(3) }],
        checkins: [],
        links: [link('b', 'g')],
      }),
    );
    expect(r.rows).toMatchObject([{ id: 'b', days: 0, hit: false, goal: 'Goal g' }]);
    expect(r.linked).toBe(1);
  });

  it('says what moved each goal, from the count before the week to the count at its end', () => {
    const moves = [
      move('a', -3, 16),
      move('a', 0, 17),
      move('b', 2, 18),
      move('a', 4, 19),
      move('a', 8, 20),
    ];
    const r = weekResults(
      input({
        movesOf: (id) => (id === 'g' ? moves : []),
        links: [link('a', 'g'), link('b', 'g')],
      }),
    );
    expect(r.shifts).toEqual([
      { goalId: 'g', goal: 'Goal g', habits: ['Workout', 'Read'], from: 16, to: 19 },
    ]);
    expect(weekResults(input({ movesOf: () => [move('a', -3, 16)] })).shifts).toEqual([]);
    expect(weekResults(input({ movesOf: () => [move('a', 1, 1)] })).shifts[0]).toMatchObject({
      from: 0,
      to: 1,
    });
  });

  it('lays out the mood row and its average', () => {
    const r = weekResults(
      input({ moods: { [day(0)]: 3, [day(1)]: 4, [day(2)]: 4, [day(3)]: null, [day(4)]: 4 } }),
    );
    expect(r.mood.map((m) => m.letter).join('')).toBe('MTWTFSS');
    expect(r.mood.map((m) => m.mood)).toEqual([3, 4, 4, null, 4, null, null]);
    expect(r.moodDays).toBe(4);
    expect(r.moodAverage).toBe('3.8');
    expect(weekResults(input()).moodAverage).toBeNull();
  });

  it('follows the week start', () => {
    const r = weekResults(input({ week: day(-1), weekStart: 7 }));
    expect(r.mood.map((m) => m.letter).join('')).toBe('SMTWTFS');
    expect(r.last).toBe(day(5));
  });
});
