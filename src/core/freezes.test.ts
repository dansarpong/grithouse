import { describe, expect, it } from 'vitest';
import {
  MAX_FREEZES,
  coverableDays,
  freezeState,
  isPerfectWeek,
  weekToJudge,
  type DayHabit,
  type FreezeRow,
} from './freezes';
import type { CheckinEvent, ScheduleVersion } from './habits';

let n = 0;
const hlc = () => String(++n).padStart(6, '0');
const earned = (week: string, id = `e${n + 1}`): FreezeRow => ({
  id,
  kind: 'earned',
  local_date: week,
  covers_date: week,
  created_hlc: hlc(),
  deleted_at: null,
});
const spent = (day: string, id = `s${n + 1}`): FreezeRow => ({
  id,
  kind: 'spent',
  local_date: day,
  covers_date: day,
  created_hlc: hlc(),
  deleted_at: null,
});
const unspent = (day: string): FreezeRow => ({
  id: `u${n + 1}`,
  kind: 'unspent',
  local_date: day,
  covers_date: day,
  created_hlc: hlc(),
  deleted_at: null,
});

describe('freezeState', () => {
  it('earns one per perfect week and spends one per covered day', () => {
    const s = freezeState([earned('2026-11-23'), earned('2026-11-30'), spent('2026-12-04')]);
    expect(s.balance).toBe(1);
    expect([...s.covered]).toEqual(['2026-12-04']);
  });
  it('holds at most three: a fourth earn is lost', () => {
    const s = freezeState(
      ['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23'].map((w) => earned(w)),
    );
    expect(s.balance).toBe(MAX_FREEZES);
  });
  it('counts a week that two devices earned once', () => {
    expect(freezeState([earned('2026-11-23', 'a'), earned('2026-11-23', 'b')]).balance).toBe(1);
  });
  it('charges a day covered twice once', () => {
    const s = freezeState([
      earned('2026-11-16'),
      earned('2026-11-23'),
      spent('2026-12-04', 'a'),
      spent('2026-12-04', 'b'),
    ]);
    expect(s.balance).toBe(1);
    expect(s.reversed).toEqual([]);
  });
  it('reverses the latest spends when two devices overspend', () => {
    const e = earned('2026-11-23');
    const first = spent('2026-12-01', 'first');
    const second = spent('2026-12-02', 'second');
    const s = freezeState([second, e, first]);
    expect(s.balance).toBe(0);
    expect([...s.covered]).toEqual(['2026-12-01']);
    expect(s.reversed).toEqual([{ id: 'second', date: '2026-12-02' }]);
  });
  it('gives the same answer whatever order the rows arrive in', () => {
    const rows = [
      earned('2026-11-16'),
      spent('2026-12-01'),
      spent('2026-12-02'),
      spent('2026-12-03'),
    ];
    const a = freezeState(rows);
    const b = freezeState([...rows].reverse());
    expect(b.balance).toBe(a.balance);
    expect([...b.covered]).toEqual([...a.covered]);
    expect(b.reversed).toEqual(a.reversed);
  });
  it('lets Undo uncover the day, give the freeze back and allow covering it again', () => {
    const rows = [earned('2026-11-23'), spent('2026-12-04'), unspent('2026-12-04')];
    expect(freezeState(rows).balance).toBe(1);
    expect(freezeState(rows).covered.size).toBe(0);
    const again = freezeState([...rows, spent('2026-12-04')]);
    expect(again.balance).toBe(0);
    expect(again.covered.has('2026-12-04')).toBe(true);
  });
  it('ignores an Undo of a day that was never covered and tombstoned rows', () => {
    const gone = { ...spent('2026-12-04'), deleted_at: '2026-12-05T00:00:00Z' };
    expect(freezeState([earned('2026-11-23'), unspent('2026-12-04'), gone]).balance).toBe(1);
  });
  it('never takes a freeze from a day nobody could pay for', () => {
    expect(freezeState([spent('2026-12-04')]).balance).toBe(0);
  });
});

const sched = (
  rule: ScheduleVersion['rule'],
  extra: Partial<ScheduleVersion> = {},
): ScheduleVersion => ({
  id: `v${++n}`,
  created_hlc: hlc(),
  effective_from: '2026-01-01',
  rule,
  times_per_week: null,
  days: null,
  deleted_at: null,
  ...extra,
});
const habit = (
  id: string,
  rule: ScheduleVersion['rule'] = 'daily',
  extra: Partial<ScheduleVersion> = {},
): DayHabit => ({
  id,
  name: id,
  schedules: [sched(rule, extra)],
});
const tick = (habit_id: string, local_date: string): CheckinEvent => ({
  id: `c${++n}`,
  habit_id,
  local_date,
  action: 'add',
  created_hlc: hlc(),
  deleted_at: null,
});

describe('coverableDays', () => {
  const today = '2026-12-09';
  it('offers yesterday back to 6 days ago, latest first, never today', () => {
    expect(coverableDays(today, [habit('a')], [], new Set())).toEqual([
      '2026-12-08',
      '2026-12-07',
      '2026-12-06',
      '2026-12-05',
      '2026-12-04',
      '2026-12-03',
    ]);
  });
  it('skips a day with every due habit done, a covered day and a hidden one', () => {
    const habits = [habit('a')];
    const days = coverableDays(today, habits, [tick('a', '2026-12-08')], new Set(['2026-12-07']), [
      '2026-12-06',
    ]);
    expect(days[0]).toBe('2026-12-05');
  });
  it('skips a day nothing was due', () => {
    const only = habit('a', 'set_days', { days: [1] });
    expect(coverableDays(today, [only], [], new Set())).toEqual(['2026-12-07']);
  });
  it('is empty with no habits', () => {
    expect(coverableDays(today, [], [], new Set())).toEqual([]);
  });
});

describe('isPerfectWeek and weekToJudge', () => {
  it('needs at least one habit asked and every asked habit to hit its target', () => {
    expect(isPerfectWeek([])).toBe(false);
    expect(isPerfectWeek([{ done: 0, target: 0 }])).toBe(false);
    expect(
      isPerfectWeek([
        { done: 3, target: 3 },
        { done: 5, target: 4 },
      ]),
    ).toBe(true);
    expect(
      isPerfectWeek([
        { done: 3, target: 3 },
        { done: 2, target: 4 },
      ]),
    ).toBe(false);
    expect(
      isPerfectWeek([
        { done: 0, target: 0 },
        { done: 1, target: 1 },
      ]),
    ).toBe(true);
  });
  it('judges the week before the one holding today', () => {
    expect(weekToJudge('2026-12-09')).toBe('2026-11-30');
    expect(weekToJudge('2026-12-07')).toBe('2026-11-30');
    expect(weekToJudge('2026-12-13')).toBe('2026-11-30');
    expect(weekToJudge('2026-12-09', 7)).toBe('2026-11-29');
  });
});
