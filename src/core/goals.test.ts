import { describe, expect, it } from 'vitest';
import {
  closedOn,
  diffLinks,
  effectiveStatus,
  goalMoves,
  goalProgress,
  goalWeekFigure,
  compareGoals,
  isActive,
  linkCovers,
  paceNeeded,
  ticksPerWeek,
  weeksLeft,
  type GoalContext,
  type GoalLike,
  type LinkLike,
} from './goals';
import { addDays, type ScheduleVersion } from './habits';
import { formatHlc } from './hlc';
import type { Checkin } from './types';

let n = 0;
const stamp = (ms: number) => formatHlc({ physical: ms, counter: 0, node: 'aaaa' });
const sched = (
  effective_from: string,
  rule: ScheduleVersion['rule'],
  extra: Partial<ScheduleVersion> = {},
): ScheduleVersion => ({
  id: `s${++n}`,
  created_hlc: String(n).padStart(6, '0'),
  effective_from,
  rule,
  times_per_week: null,
  days: null,
  deleted_at: null,
  ...extra,
});
// `at` is when the tick was logged (a stamp), defaulting to the day itself at noon.
const tick = (
  local_date: string,
  habit_id = 'h1',
  action: Checkin['action'] = 'add',
  at = `${local_date}T12:00:00`,
) => ({
  id: `e${++n}`,
  habit_id,
  local_date,
  action,
  created_hlc: stamp(new Date(at).getTime()) + `-${n}`,
  deleted_at: null,
});
const goal = (over: Partial<GoalLike> = {}): GoalLike => ({
  id: 'g1',
  type: 'total',
  target: 48,
  starts_on: null,
  ends_on: null,
  status: 'in_progress',
  achieved_on: null,
  field_hlc: {},
  ...over,
});
const link = (over: Partial<LinkLike> = {}): LinkLike => ({
  id: `l${++n}`,
  habit_id: 'h1',
  goal_id: 'g1',
  linked_on: '2026-11-01',
  unlinked_on: null,
  deleted_at: null,
  ...over,
});
const ctx = (events: GoalContext['events'], versions: ScheduleVersion[], today = '2026-12-06') =>
  ({
    today,
    weekStart: 1,
    schedulesOf: () => versions,
    events,
  }) satisfies GoalContext;

// Mon 30 Nov 2026 ... Sun 6 Dec 2026.
describe('linkCovers', () => {
  it('covers from the day linked up to, not including, the day unlinked', () => {
    const l = link({ linked_on: '2026-12-02', unlinked_on: '2026-12-05' });
    expect(linkCovers(l, '2026-12-01')).toBe(false);
    expect(linkCovers(l, '2026-12-02')).toBe(true);
    expect(linkCovers(l, '2026-12-04')).toBe(true);
    expect(linkCovers(l, '2026-12-05')).toBe(false);
  });
  it('never covers a deleted link', () => {
    expect(linkCovers(link({ deleted_at: '2026-12-01T00:00:00Z' }), '2026-12-06')).toBe(false);
  });
});

describe('total goals', () => {
  const daily = [sched('2026-11-01', 'daily')];

  it('counts one per done day of a linked habit', () => {
    const events = [tick('2026-12-04'), tick('2026-12-05'), tick('2026-12-06')];
    const p = goalProgress(goal(), [link()], ctx(events, daily));
    expect(p).toMatchObject({ count: 3, target: 48, pct: 6, reached: false });
  });

  it('counts nothing without a link', () => {
    expect(goalProgress(goal(), [], ctx([tick('2026-12-06')], daily)).count).toBe(0);
    expect(
      goalProgress(goal(), [link({ goal_id: 'other' })], ctx([tick('2026-12-06')], daily)).count,
    ).toBe(0);
  });

  it('a removed tick takes the day back out, and a redo puts it back', () => {
    const events = [tick('2026-12-05', 'h1', 'add'), tick('2026-12-05', 'h1', 'remove')];
    expect(goalProgress(goal(), [link()], ctx(events, daily)).count).toBe(0);
    events.push(tick('2026-12-05', 'h1', 'add'));
    expect(goalProgress(goal(), [link()], ctx(events, daily)).count).toBe(1);
  });

  it('does not count ticks from before the link or from after it was closed', () => {
    const l = link({ linked_on: '2026-12-03', unlinked_on: '2026-12-05' });
    const events = ['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'].map((d) =>
      tick(d),
    );
    expect(goalProgress(goal(), [l], ctx(events, daily)).count).toBe(2);
  });

  it('counts both spans of a habit that was unlinked and linked again', () => {
    const a = link({ linked_on: '2026-12-01', unlinked_on: '2026-12-03' });
    const b = link({ linked_on: '2026-12-05' });
    const events = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'].map((d) =>
      tick(d),
    );
    expect(goalProgress(goal(), [a, b], ctx(events, daily)).count).toBe(3);
  });

  it('counts only ticks inside the goal dates', () => {
    const g = goal({ starts_on: '2026-12-02', ends_on: '2026-12-04' });
    const events = ['2026-12-01', '2026-12-02', '2026-12-04', '2026-12-05'].map((d) => tick(d));
    expect(goalProgress(g, [link()], ctx(events, daily)).count).toBe(2);
  });

  it('sums several habits that feed one goal, and ignores other habits', () => {
    const links = [link(), link({ habit_id: 'h2' })];
    const events = [tick('2026-12-05', 'h1'), tick('2026-12-05', 'h2'), tick('2026-12-05', 'h3')];
    expect(goalProgress(goal(), links, ctx(events, daily)).count).toBe(2);
  });

  it('a back-dated tick counts on its own day and says when it was logged', () => {
    const events = [
      tick('2026-12-03', 'h1', 'add', '2026-12-04T09:00:00'),
      tick('2026-12-06', 'h1', 'add', '2026-12-06T09:00:00'),
    ];
    const moves = goalMoves(goal(), [link()], ctx(events, daily));
    expect(moves.map((m) => [m.date, m.total, m.loggedOn])).toEqual([
      ['2026-12-03', 1, '2026-12-04'],
      ['2026-12-06', 2, null],
    ]);
  });

  it('a back-dated tick for a day before the link does not count', () => {
    const l = link({ linked_on: '2026-12-06' });
    const events = [tick('2026-12-04', 'h1', 'add', '2026-12-06T09:00:00')];
    expect(goalProgress(goal(), [l], ctx(events, daily)).count).toBe(0);
  });

  it('stops counting at the day an achieved goal was achieved', () => {
    const g = goal({ status: 'achieved', achieved_on: '2026-12-04' });
    const events = ['2026-12-03', '2026-12-04', '2026-12-05'].map((d) => tick(d));
    expect(goalProgress(g, [link()], ctx(events, daily)).count).toBe(2);
    expect(closedOn(g)).toBe('2026-12-04');
  });

  it('reports the target reached', () => {
    const p = goalProgress(
      goal({ target: 2 }),
      [link()],
      ctx([tick('2026-12-05'), tick('2026-12-06')], daily),
    );
    expect(p).toMatchObject({ count: 2, pct: 100, reached: true });
  });

  it('ignores deleted check-ins and deleted links', () => {
    const e = { ...tick('2026-12-06'), deleted_at: '2026-12-06T10:00:00Z' };
    expect(goalProgress(goal(), [link()], ctx([e], daily)).count).toBe(0);
    expect(
      goalProgress(goal(), [link({ deleted_at: 'x' })], ctx([tick('2026-12-06')], daily)).count,
    ).toBe(0);
  });
});

describe('consistency goals', () => {
  const g = (over: Partial<GoalLike> = {}) => goal({ type: 'consistency', target: 12, ...over });
  const three = [sched('2026-11-01', 'times_per_week', { times_per_week: 3 })];

  it('counts a week when the habit hits its weekly target', () => {
    // Week of Mon 30 Nov: three ticks. Week of 23 Nov: two (a miss).
    const events = ['2026-12-01', '2026-12-03', '2026-12-05', '2026-11-24', '2026-11-26'].map((d) =>
      tick(d),
    );
    const moves = goalMoves(g(), [link()], ctx(events, three));
    expect(moves).toHaveLength(1);
    expect(moves[0]).toMatchObject({
      date: '2026-12-05',
      week: '2026-11-30',
      weekDone: 3,
      weekTarget: 3,
      total: 1,
    });
  });

  it('counts the week in progress as soon as the target is reached', () => {
    const events = ['2026-12-01', '2026-12-02'].map((d) => tick(d));
    expect(goalProgress(g(), [link()], ctx(events, three)).count).toBe(0);
    events.push(tick('2026-12-03'));
    expect(goalProgress(g(), [link()], ctx(events, three)).count).toBe(1);
  });

  it('takes a hit back when a tick is removed', () => {
    const events = ['2026-12-01', '2026-12-02', '2026-12-03'].map((d) => tick(d));
    events.push(tick('2026-12-03', 'h1', 'remove'));
    expect(goalProgress(g(), [link()], ctx(events, three)).count).toBe(0);
  });

  it('a back-dated tick that completes a past week counts that week', () => {
    const events = [
      tick('2026-11-24'),
      tick('2026-11-25'),
      tick('2026-11-27', 'h1', 'add', '2026-12-01T08:00:00'),
    ];
    const moves = goalMoves(g(), [link()], ctx(events, three, '2026-12-01'));
    expect(moves.map((m) => [m.week, m.date, m.loggedOn])).toEqual([
      ['2026-11-23', '2026-11-27', '2026-12-01'],
    ]);
  });

  it('judges each week by the schedule then: a later change keeps earlier hits', () => {
    const versions = [
      sched('2026-11-01', 'times_per_week', { times_per_week: 2 }),
      sched('2026-12-01', 'times_per_week', { times_per_week: 5 }),
    ];
    const events = [tick('2026-11-24'), tick('2026-11-26'), tick('2026-12-01'), tick('2026-12-02')];
    const moves = goalMoves(g(), [link()], ctx(events, versions));
    expect(moves.map((m) => m.week)).toEqual(['2026-11-23']);
  });

  describe('a week cut short by the link or the goal dates', () => {
    const daily = [sched('2026-11-01', 'daily')];
    const days = (from: string, n: number) => Array.from({ length: n }, (_, i) => addDays(from, i));

    it('asks a daily habit linked on Wednesday only for Wednesday to Sunday', () => {
      const events = days('2026-12-02', 5).map((d) => tick(d));
      const moves = goalMoves(
        g(),
        [link({ linked_on: '2026-12-02' })],
        ctx(events, daily, '2026-12-06'),
      );
      expect(moves).toHaveLength(1);
      expect(moves[0]).toMatchObject({
        weekDone: 5,
        weekTarget: 5,
        partFrom: '2026-12-02',
        partTo: null,
      });
    });

    it('still needs every due day inside the part', () => {
      const events = days('2026-12-02', 4).map((d) => tick(d));
      expect(goalMoves(g(), [link({ linked_on: '2026-12-02' })], ctx(events, daily)).length).toBe(
        0,
      );
    });

    it('a set-days habit needs the due days from the link on', () => {
      const mwf = [sched('2026-11-01', 'set_days', { days: [1, 3, 5] })];
      const m = goalMoves(g(), [link({ linked_on: '2026-12-03' })], ctx([tick('2026-12-04')], mwf));
      expect(m).toHaveLength(1);
      expect(m[0]).toMatchObject({ weekTarget: 1, partFrom: '2026-12-03' });
    });

    it('a part with no due day left cannot count', () => {
      const mw = [sched('2026-11-01', 'set_days', { days: [1, 3] })];
      const m = goalMoves(g(), [link({ linked_on: '2026-12-04' })], ctx([tick('2026-12-05')], mw));
      expect(m).toHaveLength(0);
    });

    it('N times a week is capped by the days in the part', () => {
      const five = [sched('2026-11-01', 'times_per_week', { times_per_week: 5 })];
      const events = days('2026-12-03', 4).map((d) => tick(d));
      const m = goalMoves(g(), [link({ linked_on: '2026-12-03' })], ctx(events, five));
      expect(m[0]).toMatchObject({ weekDone: 4, weekTarget: 4 });
      const three = [sched('2026-11-01', 'times_per_week', { times_per_week: 3 })];
      const m3 = goalMoves(
        g(),
        [link({ linked_on: '2026-12-03' })],
        ctx(
          days('2026-12-03', 3).map((d) => tick(d)),
          three,
        ),
      );
      expect(m3[0]).toMatchObject({ weekTarget: 3 });
    });

    it('a gap between two links in one week is not asked for', () => {
      const events = days('2026-11-30', 7).map((d) => tick(d));
      const links = [
        link({ linked_on: '2026-11-30', unlinked_on: '2026-12-02' }),
        link({ linked_on: '2026-12-04' }),
      ];
      const m = goalMoves(g(), links, ctx(events, daily));
      expect(m).toHaveLength(1);
      expect(m[0]).toMatchObject({ weekDone: 5, weekTarget: 5, partFrom: null, partTo: null });
    });

    it('achieving mid-week never cuts the week: it counts only if already met', () => {
      const events = days('2026-11-30', 3).map((d) => tick(d));
      const closed = g({ status: 'achieved', achieved_on: '2026-12-02' });
      expect(goalMoves(closed, [link()], ctx(events, daily))).toHaveLength(0);
      const met = [sched('2026-11-01', 'times_per_week', { times_per_week: 3 })];
      const m = goalMoves(closed, [link()], ctx(events, met));
      expect(m).toHaveLength(1);
      expect(m[0]).toMatchObject({ weekDone: 3, weekTarget: 3, partTo: null });
    });

    it('the Fed by figure is the goal’s part of the week', () => {
      const events = days('2026-12-03', 4).map((d) => tick(d));
      const f = goalWeekFigure(
        g(),
        [link({ linked_on: '2026-12-03' })],
        { id: 'h1', versions: daily, events },
        '2026-11-30',
        { today: '2026-12-06', weekStart: 1 },
      );
      expect(f).toMatchObject({ done: 4, target: 4, partFrom: '2026-12-03', partTo: null });
    });

    it('tells an end-date cut with no due day from a late link', () => {
      const wedFri = [sched('2026-11-01', 'set_days', { days: [3, 5] })];
      const fig = (goal: ReturnType<typeof g>, l: ReturnType<typeof link>) =>
        goalWeekFigure(goal, [l], { id: 'h1', versions: wedFri, events: [] }, '2026-11-30', {
          today: '2026-12-06',
          weekStart: 1,
        });
      expect(fig(g({ ends_on: '2026-12-01' }), link({ linked_on: '2026-11-30' }))).toMatchObject({
        target: 0,
        endCut: true,
      });
      expect(fig(g(), link({ linked_on: '2026-12-06' }))).toMatchObject({
        target: 0,
        endCut: false,
      });
    });

    it('the goal end date cuts the last week the same way', () => {
      const events = days('2026-11-30', 3).map((d) => tick(d));
      const m = goalMoves(g({ ends_on: '2026-12-02' }), [link()], ctx(events, daily));
      expect(m[0]).toMatchObject({ weekTarget: 3, partTo: '2026-12-02', partFrom: null });
    });
  });

  it('a daily habit hits when every day of the week is done', () => {
    const daily = [sched('2026-11-01', 'daily')];
    const week = [
      '2026-11-23',
      '2026-11-24',
      '2026-11-25',
      '2026-11-26',
      '2026-11-27',
      '2026-11-28',
      '2026-11-29',
    ];
    expect(
      goalProgress(
        g(),
        [link()],
        ctx(
          week.map((d) => tick(d)),
          daily,
        ),
      ).count,
    ).toBe(1);
    expect(
      goalProgress(
        g(),
        [link()],
        ctx(
          week.slice(1).map((d) => tick(d)),
          daily,
        ),
      ).count,
    ).toBe(0);
  });

  it('two habits that both hit one week count once', () => {
    const links = [link(), link({ habit_id: 'h2' })];
    const events = ['2026-12-01', '2026-12-02', '2026-12-03'].flatMap((d) => [
      tick(d, 'h1'),
      tick(d, 'h2'),
    ]);
    expect(goalProgress(g(), links, ctx(events, three)).count).toBe(1);
  });

  it('ticks before the link do not help a week reach its target', () => {
    const l = link({ linked_on: '2026-12-03' });
    const events = ['2026-12-01', '2026-12-02', '2026-12-03'].map((d) => tick(d));
    expect(goalProgress(g(), [l], ctx(events, three)).count).toBe(0);
  });

  it('weeks before the goal starts or after it ends do not count', () => {
    const wk = (a: string, b: string, c: string) => [a, b, c].map((d) => tick(d));
    const events = [
      ...wk('2026-11-17', '2026-11-18', '2026-11-19'),
      ...wk('2026-11-24', '2026-11-25', '2026-11-26'),
      ...wk('2026-12-01', '2026-12-02', '2026-12-03'),
    ];
    const bounded = g({ starts_on: '2026-11-23', ends_on: '2026-11-29' });
    expect(goalProgress(bounded, [link()], ctx(events, three)).count).toBe(1);
  });
});

describe('status and pace', () => {
  it('is not started until something counted or while the start is ahead', () => {
    expect(effectiveStatus(goal(), 0, '2026-12-06')).toBe('not_started');
    expect(effectiveStatus(goal(), 1, '2026-12-06')).toBe('in_progress');
    expect(effectiveStatus(goal({ starts_on: '2027-01-04' }), 3, '2026-12-06')).toBe('not_started');
    expect(effectiveStatus(goal({ status: 'achieved' }), 0, '2026-12-06')).toBe('achieved');
    expect(effectiveStatus(goal({ status: 'dropped' }), 9, '2026-12-06')).toBe('dropped');
  });

  it('rounds weeks left up and paces the rest over them', () => {
    const g = goal({ ends_on: '2027-02-28' });
    expect(weeksLeft(g, '2026-12-06')).toBe(12);
    expect(paceNeeded(g, 19, '2026-12-06')).toBe(2.4);
    expect(weeksLeft(goal(), '2026-12-06')).toBeNull();
    expect(paceNeeded(goal({ ends_on: '2026-12-01' }), 1, '2026-12-06')).toBeNull();
  });

  it('knows which goals are open', () => {
    expect(isActive({ status: 'in_progress', deleted_at: null })).toBe(true);
    expect(isActive({ status: 'achieved', deleted_at: null })).toBe(false);
    expect(isActive({ status: 'in_progress', deleted_at: 'x' })).toBe(false);
  });
});

describe('diffLinks', () => {
  const key = (l: LinkLike) => l.habit_id;
  it('adds new ones, closes dropped ones and leaves the rest', () => {
    const a = link({ habit_id: 'a' });
    const b = link({ habit_id: 'b' });
    const old = link({ habit_id: 'c', linked_on: '2026-11-01', unlinked_on: '2026-11-10' });
    const r = diffLinks([a, b, old], ['a', 'c', 'd'], key, '2026-12-06');
    expect(r.add.sort()).toEqual(['c', 'd']);
    expect(r.close).toEqual([b.id]);
  });
});

describe('ticksPerWeek', () => {
  it('buckets moves into the last weeks, this week last', () => {
    const moves = [
      { date: '2026-12-01', total: 1 },
      { date: '2026-12-06', total: 2 },
      { date: '2026-11-25', total: 3 },
    ].map((m) => ({
      ...m,
      habit_id: 'h1',
      loggedOn: null,
      week: null,
      weekDone: null,
      weekTarget: null,
      partFrom: null,
      partTo: null,
    }));
    const weeks = ticksPerWeek(moves, '2026-12-06', 1, 3);
    expect(weeks.map((w) => [w.week, w.count])).toEqual([
      ['2026-11-16', 0],
      ['2026-11-23', 1],
      ['2026-11-30', 2],
    ]);
  });
});

describe('compareGoals', () => {
  const g = (
    name: string,
    ends_on: string | null,
    status: 'in_progress' | 'achieved' = 'in_progress',
    at = '',
  ) => ({
    name,
    ends_on,
    status,
    achieved_on: at || null,
    field_hlc: {},
  });
  it('orders goals closed the same day by the stamp of the change, newest first', () => {
    const at = (name: string, stamp: string) => ({
      ...g(name, null, 'achieved', '2026-12-06'),
      field_hlc: { status: stamp },
    });
    const list = [at('alpha', '000000000001-0000-a'), at('zed', '000000000009-0000-a')];
    expect(list.sort(compareGoals).map((x) => x.name)).toEqual(['zed', 'alpha']);
  });
  it('orders active by end date, no end last, then name; closed newest first', () => {
    const list = [g('b', null), g('a', null), g('z', '2027-01-01'), g('y', '2026-12-31')];
    expect(list.sort(compareGoals).map((x) => x.name)).toEqual(['y', 'z', 'a', 'b']);
    const closed = [
      g('old', null, 'achieved', '2026-11-01'),
      g('new', null, 'achieved', '2026-12-01'),
    ];
    expect(closed.sort(compareGoals).map((x) => x.name)).toEqual(['new', 'old']);
  });
});

describe('goalMoves at scale', () => {
  const sched = [
    {
      id: 's',
      habit_id: 'h',
      created_hlc: '0',
      effective_from: '2020-01-01',
      rule: 'daily' as const,
      times_per_week: null,
      days: null,
      deleted_at: null,
    },
  ];
  const events = (from: string, days: number) =>
    Array.from({ length: days }, (_, i) => ({
      id: `e${i}`,
      habit_id: 'h',
      local_date: addDays(from, i),
      value: 1,
      action: 'add' as const,
      created_hlc: `0${String(i).padStart(11, '0')}-0000-n`,
      deleted_at: null,
    }));
  const link = {
    id: 'l',
    habit_id: 'h',
    goal_id: 'g',
    linked_on: '2023-12-06',
    unlinked_on: null,
    deleted_at: null,
  };
  const ctx = (): GoalContext => ({
    today: '2026-12-06',
    weekStart: 1,
    schedulesOf: () => sched,
    events: events('2023-12-06', 1096),
  });
  const base = {
    id: 'g',
    target: 100000,
    starts_on: null,
    ends_on: null,
    status: 'in_progress' as const,
    achieved_on: null,
    field_hlc: {},
  };

  it('stays fast over three years of daily history, for both types', () => {
    for (const type of ['total', 'consistency'] as const) {
      const t = performance.now();
      const moves = goalMoves({ ...base, type }, [link], ctx());
      expect(performance.now() - t).toBeLessThan(250);
      expect(moves.length).toBeGreaterThan(type === 'total' ? 1000 : 150);
    }
  });

  it('does not walk from a far-past or far-future start date', () => {
    for (const starts_on of ['0202-01-01', '2000-01-01', '9999-12-31']) {
      const t = performance.now();
      goalMoves({ ...base, type: 'consistency', starts_on }, [link], ctx());
      expect(performance.now() - t).toBeLessThan(250);
    }
  });
});

describe('diffLinks with canClose', () => {
  it('leaves links the caller could not see', () => {
    const l = (id: string, goal: string) => ({
      id,
      habit_id: 'h',
      goal_id: goal,
      linked_on: '2026-12-01',
      unlinked_on: null,
      deleted_at: null,
    });
    const change = diffLinks(
      [l('1', 'a'), l('2', 'b')],
      [],
      (x) => x.goal_id,
      '2026-12-06',
      (x) => x.goal_id === 'a',
    );
    expect(change.close).toEqual(['1']);
  });
});
