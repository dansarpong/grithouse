import { describe, expect, it } from 'vitest';
import type { AmountEvent } from './amount';
import {
  amountMoves,
  countsInUnit,
  mixedMoves,
  mixedState,
  runFitsDates,
  runState,
  weightsError,
  type AmountHabit,
  type TypedContext,
  equalWeights,
} from './goal-types';
import type { GoalLike, LinkLike } from './goals';
import type { CheckinEvent, ScheduleVersion } from './habits';

let n = 0;
const goal = (
  over: Partial<GoalLike & { unit: string | null; weights: Record<string, number> }> = {},
) => ({
  id: 'g1',
  type: 'amount' as const,
  target: 1000,
  unit: 'min',
  weights: {},
  starts_on: null,
  ends_on: null,
  status: 'in_progress' as const,
  achieved_on: null,
  field_hlc: {},
  ...over,
});
const link = (habit_id = 'h1', over: Partial<LinkLike> = {}): LinkLike => ({
  id: `l${++n}`,
  habit_id,
  goal_id: 'g1',
  linked_on: '2026-11-01',
  unlinked_on: null,
  deleted_at: null,
  ...over,
});
const log = (
  date: string,
  value: number,
  action: 'add' | 'remove' = 'add',
  habit = 'h1',
  hlc?: string,
): AmountEvent => ({
  id: `e${++n}`,
  habit_id: habit,
  local_date: date,
  value,
  action,
  created_hlc: hlc ?? String(n).padStart(8, '0'),
  deleted_at: null,
});
const daily: ScheduleVersion = {
  id: 's1',
  created_hlc: '000001',
  effective_from: '2026-11-01',
  rule: 'daily',
  times_per_week: null,
  days: null,
  deleted_at: null,
};
const setDays = (days: number[]): ScheduleVersion => ({
  ...daily,
  rule: 'set_days',
  days: days as never,
});
const perWeek: ScheduleVersion = { ...daily, rule: 'times_per_week', times_per_week: 3 };
const tickOf = (date: string, habit = 'h1', action: 'add' | 'remove' = 'add'): CheckinEvent => ({
  id: `t${++n}`,
  habit_id: habit,
  local_date: date,
  action,
  created_hlc: String(n).padStart(8, '0'),
  deleted_at: null,
});
const habitOf =
  (over: Partial<AmountHabit> = {}) =>
  (): AmountHabit => ({
    unit: 'min',
    unitChangedOn: null,
    amount: true,
    ...over,
  });
const ctx = (over: Partial<TypedContext> = {}): TypedContext => ({
  today: '2026-12-06',
  habit: habitOf(),
  schedulesOf: () => [daily],
  raw: [],
  ticks: [],
  covered: new Set(),
  ...over,
});

describe('Amount goals', () => {
  it('sums each day a linked amount habit logged, running', () => {
    const raw = [log('2026-12-04', 20), log('2026-12-05', 20), log('2026-12-05', 5)];
    const moves = amountMoves(goal(), [link()], ctx({ raw }));
    expect(moves.map((m) => [m.date, m.amount, m.total])).toEqual([
      ['2026-12-04', 20, 20],
      ['2026-12-05', 25, 45],
    ]);
  });
  it('nets removes against adds and lists no day that nets 0', () => {
    const raw = [log('2026-12-04', 20), log('2026-12-04', 20, 'remove')];
    expect(amountMoves(goal(), [link()], ctx({ raw }))).toEqual([]);
  });
  it('counts only logs while a link covered the day and inside the goal dates', () => {
    const raw = [log('2026-11-10', 10), log('2026-12-01', 10), log('2026-12-04', 10)];
    const l = link('h1', { linked_on: '2026-11-15', unlinked_on: '2026-12-03' });
    const g = goal({ starts_on: '2026-11-20' });
    expect(amountMoves(g, [l], ctx({ raw })).map((m) => m.date)).toEqual(['2026-12-01']);
    const closed = goal({ ends_on: '2026-12-02' });
    expect(amountMoves(closed, [link()], ctx({ raw })).map((m) => m.date)).toEqual([
      '2026-11-10',
      '2026-12-01',
    ]);
  });
  it('counts only amount habits in the goal unit', () => {
    const raw = [log('2026-12-04', 8, 'add', 'pages'), log('2026-12-04', 8, 'add', 'yes')];
    const habit = (id: string): AmountHabit | undefined =>
      id === 'pages'
        ? { unit: 'pages', unitChangedOn: null, amount: true }
        : { unit: null, unitChangedOn: null, amount: false };
    const links = [link('pages'), link('yes')];
    expect(amountMoves(goal(), links, ctx({ raw, habit }))).toEqual([]);
    expect(
      amountMoves(goal({ unit: ' Pages ' }), links, ctx({ raw, habit })).map((m) => m.total),
    ).toEqual([8]);
  });
  it('stops counting a habit whose unit changed, from that day, and keeps what came before', () => {
    const raw = [log('2026-12-02', 10), log('2026-12-03', 10), log('2026-12-04', 10)];
    const habit = habitOf({ unit: 'glasses', unitChangedOn: '2026-12-03' });
    expect(amountMoves(goal(), [link()], ctx({ raw, habit })).map((m) => m.date)).toEqual([
      '2026-12-02',
    ]);
    expect(countsInUnit('min', habit(), '2026-12-03')).toBe(false);
    expect(countsInUnit('glasses', habit(), '2026-12-04')).toBe(true);
  });
});

describe('Run goals', () => {
  const g = (over = {}) => goal({ type: 'streak', target: 30, unit: null, ...over });
  const ticks = (...dates: string[]) => dates.map((d) => tickOf(d));

  it('counts the longest run of days every linked habit due was done', () => {
    const t = ticks('2026-12-01', '2026-12-02', '2026-12-03', '2026-12-05', '2026-12-06');
    const s = runState(g(), [link()], ctx({ ticks: t }));
    expect(s.longest).toBe(3);
    expect(s.current).toBe(2);
    expect(s.restarting).toBe(false);
    expect(s.moves.map((m) => [m.date, m.longest])).toEqual([
      ['2026-12-01', 1],
      ['2026-12-02', 2],
      ['2026-12-03', 3],
    ]);
  });
  it('never drops: a later short run leaves the longest', () => {
    const t = ticks('2026-11-20', '2026-11-21', '2026-11-22', '2026-12-05');
    const s = runState(g(), [link()], ctx({ ticks: t }));
    expect(s.longest).toBe(3);
  });
  it('is not broken by today until it is over', () => {
    const t = ticks('2026-12-04', '2026-12-05');
    const s = runState(g(), [link()], ctx({ ticks: t }));
    expect(s.current).toBe(2);
    expect(s.days.at(-1)).toEqual({ date: '2026-12-06', kind: 'today' });
  });
  it('restarts at the next due day after a miss', () => {
    const t = ticks('2026-12-03', '2026-12-04');
    const s = runState(g(), [link()], ctx({ ticks: t, today: '2026-12-07' }));
    expect(s.current).toBe(0);
    expect(s.restarting).toBe(true);
  });
  it('skips days with nothing due and breaks on a due day not done', () => {
    // Set days Mon (1), Wed (3), Fri (5): 2026-12-07 is a Monday.
    const versions = [setDays([1, 3, 5])];
    const t = ticks('2026-12-02', '2026-12-04', '2026-12-07', '2026-12-09');
    const s = runState(
      g(),
      [link()],
      ctx({ ticks: t, schedulesOf: () => versions, today: '2026-12-10' }),
    );
    expect(s.longest).toBe(4);
    const missed = ticks('2026-12-02', '2026-12-07');
    const m = runState(
      g(),
      [link()],
      ctx({ ticks: missed, schedulesOf: () => versions, today: '2026-12-10' }),
    );
    expect(m.longest).toBe(1);
    expect(m.days.some((d) => d.kind === 'none')).toBe(true);
  });
  it('lets a freeze bridge a day without adding to the run', () => {
    const t = ticks('2026-12-03', '2026-12-05', '2026-12-06');
    const covered = new Set(['2026-12-04']);
    const s = runState(g(), [link()], ctx({ ticks: t, covered }));
    expect(s.longest).toBe(3);
    expect(s.days.find((d) => d.date === '2026-12-04')?.kind).toBe('covered');
  });
  it('needs every linked habit due that day to be done', () => {
    const links = [link('a'), link('b')];
    const t = [tickOf('2026-12-04', 'a'), tickOf('2026-12-04', 'b'), tickOf('2026-12-05', 'a')];
    const s = runState(g(), links, ctx({ ticks: t, today: '2026-12-06' }));
    expect(s.longest).toBe(1);
  });
  it('ignores a times-a-week habit and counts from the later of the start and the link', () => {
    const s = runState(
      g(),
      [link('h1')],
      ctx({ ticks: ticks('2026-12-05'), schedulesOf: () => [perWeek] }),
    );
    expect(s.longest).toBe(0);
    expect(s.days.every((d) => d.kind === 'none')).toBe(true);
    const late = runState(
      g({ starts_on: '2026-12-04' }),
      [link()],
      ctx({ ticks: ticks('2026-12-01', '2026-12-02', '2026-12-04') }),
    );
    expect(late.longest).toBe(1);
  });
  it('stops at the closing day', () => {
    const t = ticks('2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04');
    const s = runState(
      g({ status: 'achieved', achieved_on: '2026-12-02' }),
      [link()],
      ctx({ ticks: t }),
    );
    expect(s.longest).toBe(2);
  });
  it('is empty with no link', () => {
    expect(runState(g(), [], ctx()).longest).toBe(0);
  });
});

describe('Mixed goals', () => {
  const g = (over = {}) =>
    goal({
      type: 'mixed',
      target: 100,
      unit: null,
      starts_on: '2026-12-01',
      ends_on: '2026-12-10',
      ...over,
    });
  const project = (tasks: [string, 'open' | 'done', string | null][]) => ({
    id: 'p1',
    tasks: tasks.map(([id, status, completed_on]) => ({ id, status, completed_on })),
  });

  it('is the weighted mean of a project and a habit, equal by default', () => {
    const p = project([
      ['t1', 'done', '2026-12-02'],
      ['t2', 'open', null],
    ]);
    // Habit: due all 10 days, done 2.
    const ticks = [tickOf('2026-12-01'), tickOf('2026-12-02')];
    const s = mixedState(g(), [link()], [p], ctx({ ticks }));
    expect(s.items.find((i) => i.kind === 'habit')).toMatchObject({ done: 2, total: 10 });
    expect(s.items.find((i) => i.kind === 'project')).toMatchObject({ done: 1, total: 2 });
    expect(s.pct).toBe(35);
  });
  it('rescales weights that do not add to 100', () => {
    const p = project([['t1', 'done', '2026-12-02']]);
    const ticks = [tickOf('2026-12-01')];
    const weights = { p1: 60, h1: 20 };
    const s = mixedState(g({ weights }), [link()], [p], ctx({ ticks }));
    // (60 * 1 + 20 * 0.1) / 80 = 0.775
    expect(s.pct).toBe(78);
    expect(s.weightTotal).toBe(80);
  });
  it('gives a weight of 0 no say and a project with no tasks 0', () => {
    const empty = project([]);
    expect(mixedState(g({ weights: { p1: 0, h1: 10 } }), [link()], [empty], ctx()).pct).toBe(0);
    const s = mixedState(g(), [], [empty], ctx());
    expect(s.pct).toBe(0);
  });
  it('counts a habit only from the end date back: no end date, no due days', () => {
    const s = mixedState(
      g({ ends_on: null }),
      [link()],
      [],
      ctx({ ticks: [tickOf('2026-12-01')] }),
    );
    expect(s.items[0]).toMatchObject({ total: 0, share: 0 });
  });
  it('counts a task done whenever it was done', () => {
    const p = project([['t1', 'done', '2026-11-01']]);
    expect(mixedState(g(), [], [p], ctx()).pct).toBe(100);
  });
  it('counts a finished project 100% and leaves a deleted item out, the weights rescaling', () => {
    const open = project([['t1', 'open', null]]);
    expect(mixedState(g(), [], [{ ...open, finished: true }], ctx()).pct).toBe(100);
    const gone = { ...open, deleted: true };
    const s = mixedState(
      g(),
      [],
      [gone, { ...project([['t2', 'done', '2026-12-01']]), id: 'p2' }],
      ctx(),
    );
    expect(s.pct).toBe(100);
    expect(s.weightTotal).toBe(1);
    expect(s.items[0]).toMatchObject({ state: 'deleted' });
    expect(mixedMoves(g(), [], [gone], ctx())).toEqual([]);
  });
  it('stops counting an archived habit at its archive day and a deleted habit altogether', () => {
    const ticks = [tickOf('2026-12-01')];
    const archived = mixedState(g(), [link()], [], {
      ...ctx({ ticks }),
      habit: () => ({ unit: null, unitChangedOn: null, amount: false }),
      archivedOn: () => '2026-12-04',
    });
    expect(archived.items[0]).toMatchObject({
      state: 'archived',
      upTo: '2026-12-04',
      total: 4,
      done: 1,
    });
    const deleted = mixedState(g(), [link()], [], { ...ctx({ ticks }), habit: () => undefined });
    expect(deleted.items[0]).toMatchObject({ state: 'deleted' });
    expect(deleted.pct).toBe(0);
  });
  it('lists what moved it with the percent after, skipping moves that leave it', () => {
    const p = project([
      ['t1', 'done', '2026-12-03'],
      ['t2', 'open', null],
    ]);
    const ticks = [tickOf('2026-12-01'), tickOf('2026-12-02')];
    const moves = mixedMoves(g({ weights: { p1: 100, h1: 0 } }), [link()], [p], ctx({ ticks }));
    expect(moves).toEqual([{ date: '2026-12-03', kind: 'task', id: 't1', pct: 50 }]);
    const both = mixedMoves(g(), [link()], [p], ctx({ ticks }));
    expect(both.map((m) => m.pct)).toEqual([5, 10, 35]);
  });
});

describe('editor rules', () => {
  it('checks typed weights', () => {
    expect(weightsError(['50', '50'])).toBeNull();
    expect(weightsError(['60', '20'])).toBeNull();
    expect(weightsError(['50', ''])).toBe('whole');
    expect(weightsError(['1.5'])).toBe('whole');
    expect(weightsError(['101'])).toBe('whole');
    expect(weightsError(['0', '0'])).toBe('zero');
  });
  it('tells when a run cannot fit the dates', () => {
    expect(runFitsDates(30, '2026-12-01', '2026-12-21')).toEqual({ fits: false, days: 21 });
    expect(runFitsDates(21, '2026-12-01', '2026-12-21').fits).toBe(true);
    expect(runFitsDates(500, null, '2026-12-21').fits).toBe(true);
  });
});

describe('equalWeights', () => {
  it('shares 100 out in whole numbers, spare points to the first items', () => {
    expect(equalWeights(1)).toEqual([100]);
    expect(equalWeights(3)).toEqual([34, 33, 33]);
    expect(equalWeights(7)).toEqual([15, 15, 14, 14, 14, 14, 14]);
    for (const n of [2, 3, 6, 7, 9, 13])
      expect(equalWeights(n).reduce((a, b) => a + b, 0)).toBe(100);
  });
});
