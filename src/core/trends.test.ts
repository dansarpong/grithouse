import { describe, expect, it } from 'vitest';
import type { CheckinEvent, ScheduleVersion } from './habits';
import { share, trendsOf, type TrendHabit, type TrendsInput } from './trends';

let n = 0;
const sched = (extra: Partial<ScheduleVersion> = {}): ScheduleVersion => ({
  id: `v${++n}`,
  created_hlc: String(n).padStart(6, '0'),
  effective_from: '2026-09-07',
  rule: 'times_per_week',
  times_per_week: 2,
  days: null,
  deleted_at: null,
  ...extra,
});
const tick = (
  habit_id: string,
  local_date: string,
  action: 'add' | 'remove' = 'add',
): CheckinEvent => ({
  id: `c${++n}`,
  habit_id,
  local_date,
  action,
  created_hlc: String(n).padStart(6, '0'),
  deleted_at: null,
});
const habit = (
  id: string,
  extra: Partial<TrendHabit> = {},
  v: Partial<ScheduleVersion> = {},
): TrendHabit => ({
  id,
  schedules: [sched(v)],
  archivedOn: null,
  ...extra,
});

const TODAY = '2026-12-09';
const base = (over: Partial<TrendsInput> = {}): TrendsInput => ({
  habits: [habit('a')],
  ticks: [],
  moods: [],
  covered: new Set(),
  today: TODAY,
  weekStart: 1,
  firstDay: '2026-09-07',
  range: 'weeks12',
  ...over,
});

describe('trendsOf weeks', () => {
  it('has no charts before the first full week', () => {
    expect(trendsOf(base({ firstDay: '2026-12-07' })).empty).toBe(true);
    expect(trendsOf(base({ firstDay: null })).empty).toBe(true);
    expect(trendsOf(base({ firstDay: '2026-12-02' })).empty).toBe(false);
  });

  it('counts targets hit and ticks per week, and marks the current week', () => {
    const t = trendsOf(
      base({
        ticks: [tick('a', '2026-11-30'), tick('a', '2026-12-01'), tick('a', '2026-12-08')],
      }),
    );
    expect(t.bars).toHaveLength(12);
    const last = t.bars.at(-1)!;
    expect(last.first).toBe('2026-12-07');
    expect(last.current).toBe(true);
    expect(last).toMatchObject({ hit: 0, due: 1, ticks: 1 });
    expect(t.bars.at(-2)).toMatchObject({
      first: '2026-11-30',
      hit: 1,
      due: 1,
      ticks: 2,
      current: false,
    });
  });

  it('starts at the first week with a habit and keeps a week with nothing due as a gap', () => {
    const t = trendsOf(
      base({
        firstDay: '2026-11-04',
        habits: [
          habit(
            'a',
            {},
            { rule: 'set_days', days: [1], times_per_week: null, effective_from: '2026-11-04' },
          ),
        ],
      }),
    );
    expect(t.bars[0]!.first).toBe('2026-11-02');
    expect(t.bars).toHaveLength(6);
    const gap = trendsOf(
      base({ habits: [habit('a', { archivedOn: '2026-11-16' })], firstDay: '2026-11-02' }),
    );
    expect(gap.bars.find((b) => b.first === '2026-11-16')).toMatchObject({ due: 0, hit: 0 });
  });

  it('leaves covered days out of the target', () => {
    const habits = [habit('a', {}, { rule: 'set_days', days: [1, 2], times_per_week: null })];
    const week = trendsOf(
      base({ habits, ticks: [tick('a', '2026-12-01')], covered: new Set(['2026-11-30']) }),
    );
    expect(week.bars.at(-2)).toMatchObject({ hit: 1, due: 1 });
  });

  it('ignores a tick that was removed and checks of habits not listed', () => {
    const t = trendsOf(
      base({
        ticks: [
          tick('a', '2026-12-01'),
          tick('a', '2026-12-01', 'remove'),
          tick('z', '2026-12-02'),
        ],
      }),
    );
    expect(t.bars.at(-2)!.ticks).toBe(0);
  });

  it('averages mood per week and shows the chart only with two weeks of it', () => {
    const one = trendsOf(base({ moods: [{ local_date: '2026-12-01', mood: 4 }] }));
    expect(one.hasMood).toBe(false);
    const two = trendsOf(
      base({
        moods: [
          { local_date: '2026-12-01', mood: 4 },
          { local_date: '2026-12-02', mood: 3 },
          { local_date: '2026-12-08', mood: 5 },
          { local_date: '2026-12-09', mood: null },
        ],
      }),
    );
    expect(two.hasMood).toBe(true);
    expect(two.bars.at(-2)!.mood).toBe(3.5);
    expect(two.bars.at(-1)!.mood).toBe(5);
    expect(two.bars.at(-3)!.mood).toBeNull();
  });

  it('gives 26 weeks for 6 months', () => {
    expect(
      trendsOf(
        base({
          range: 'months6',
          firstDay: '2026-01-05',
          habits: [habit('a', {}, { effective_from: '2026-01-05' })],
        }),
      ).bars,
    ).toHaveLength(26);
  });

  it('follows a week start that changed: the week in progress ends short', () => {
    const rule = [
      ['2000-01-01', 1],
      ['2026-12-13', 7],
    ] as const;
    const t = trendsOf(
      base({ weekStart: rule, today: '2026-12-14', ticks: [tick('a', '2026-12-10')] }),
    );
    const [cut, now] = t.bars.slice(-2);
    expect(cut).toMatchObject({
      first: '2026-12-07',
      last: '2026-12-12',
      hit: 0,
      due: 1,
      ticks: 1,
    });
    expect(now).toMatchObject({ first: '2026-12-13', current: true });
  });
});

describe('trendsOf months', () => {
  it('gives calendar months, the share hit and the current month', () => {
    const t = trendsOf(
      base({
        range: 'year',
        ticks: [tick('a', '2026-11-02'), tick('a', '2026-11-03'), tick('a', '2026-11-30')],
      }),
    );
    expect(t.unit).toBe('month');
    expect(t.bars.map((b) => b.first.slice(0, 7))).toEqual([
      '2026-09',
      '2026-10',
      '2026-11',
      '2026-12',
    ]);
    expect(t.bars.at(-1)).toMatchObject({ current: true, last: '2026-12-31' });
    const nov = t.bars.find((b) => b.first === '2026-11-01')!;
    expect(nov.ticks).toBe(3);
    expect(nov.hit).toBe(1);
    expect(share(nov)).toBe(20);
    expect(share({ hit: 0, due: 0 })).toBeNull();
  });
});
