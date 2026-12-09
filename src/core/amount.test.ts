import { describe, expect, it } from 'vitest';
import { amountError, parseAmount, sameUnit } from './amount-input';
import { dayTotal, targetOn, tickEvents, type AmountEvent, type AmountVersion } from './amount';
import { dayState, weeklyProgress } from './habits';

let n = 0;
const ev = (
  local_date: string,
  value: number,
  action: 'add' | 'remove' = 'add',
  habit_id = 'q',
  hlc?: string,
): AmountEvent => ({
  id: `e${++n}`,
  habit_id,
  local_date,
  value,
  action,
  created_hlc: hlc ?? String(1000 + n).padStart(8, '0'),
  deleted_at: null,
});
const version = (target: number | null, from = '2026-11-01'): AmountVersion => ({
  id: `s${++n}`,
  created_hlc: String(n).padStart(6, '0'),
  effective_from: from,
  rule: 'daily',
  times_per_week: null,
  days: null,
  deleted_at: null,
  quantity_target: target,
});

describe('dayTotal', () => {
  it('is adds minus removes, so two offline +10 logs both count', () => {
    const events = [ev('2026-12-06', 10), ev('2026-12-06', 10), ev('2026-12-06', 5, 'remove')];
    expect(dayTotal(events, 'q', '2026-12-06')).toBe(15);
  });
  it('never goes below 0 and ignores other days, habits and deleted events', () => {
    const gone = { ...ev('2026-12-06', 9), deleted_at: '2026-12-07T00:00:00Z' };
    const events = [
      ev('2026-12-06', 3, 'remove', 'q', '00000001'),
      ev('2026-12-06', 2, 'add', 'q', '00000002'),
      ev('2026-12-05', 8),
      ev('2026-12-06', 8, 'add', 'other'),
      gone,
    ];
    expect(dayTotal(events, 'q', '2026-12-06')).toBe(2);
  });
});

describe('targetOn', () => {
  it('reads the target of the version in force that day', () => {
    const v = [version(8, '2026-11-01'), version(10, '2026-12-03')];
    expect(targetOn(v, '2026-12-02')).toBe(8);
    expect(targetOn(v, '2026-12-03')).toBe(10);
    expect(targetOn(v, '2026-10-01')).toBeNull();
  });
});

describe('tickEvents', () => {
  const versions = [version(8)];
  const run = (events: AmountEvent[], isAmount = (id: string) => id === 'q') =>
    tickEvents(isAmount, (id, d) => (isAmount(id) ? targetOn(versions, d) : null), events);

  it('makes a day done only once its total reaches the target', () => {
    const part = run([ev('2026-12-06', 5)]);
    expect(dayState(part, 'q', '2026-12-06')).toBe('not_done');
    const full = run([ev('2026-12-06', 5), ev('2026-12-06', 3)]);
    expect(dayState(full, 'q', '2026-12-06')).toBe('done');
  });
  it('counts a day over its target and undoes it when taken back under', () => {
    const over = run([ev('2026-12-06', 12)]);
    expect(dayState(over, 'q', '2026-12-06')).toBe('done');
    const back = run([ev('2026-12-06', 12), ev('2026-12-06', 5, 'remove')]);
    expect(dayState(back, 'q', '2026-12-06')).toBe('not_done');
    // The tick was added once: XP keeps it (an add exists).
    expect(back.filter((e) => e.action === 'add')).toHaveLength(1);
  });
  it('stamps the add at the entry that reached the target', () => {
    const a = ev('2026-12-06', 5, 'add', 'q', '00000010');
    const b = ev('2026-12-06', 3, 'add', 'q', '00000020');
    const [t] = run([a, b]);
    expect(t!.created_hlc).toBe('00000020');
  });
  it('is the same whatever order the entries arrive in (merged offline logs)', () => {
    const a = ev('2026-12-06', 5, 'add', 'q', '00000010');
    const b = ev('2026-12-06', 3, 'add', 'q', '00000020');
    expect(run([b, a]).map((e) => e.created_hlc)).toEqual(run([a, b]).map((e) => e.created_hlc));
  });
  it('judges each day by the target of its own schedule version', () => {
    const v = [version(8, '2026-11-01'), version(4, '2026-12-05')];
    const out = tickEvents(
      (id) => id === 'q',
      (_, d) => targetOn(v, d),
      [ev('2026-12-04', 5), ev('2026-12-05', 5)],
    );
    expect(dayState(out, 'q', '2026-12-04')).toBe('not_done');
    expect(dayState(out, 'q', '2026-12-05')).toBe('done');
  });
  it('leaves yes/no habits alone and drops deleted entries', () => {
    const yes = ev('2026-12-06', 1, 'add', 'y');
    const gone = { ...ev('2026-12-06', 9), deleted_at: '2026-12-07T00:00:00Z' };
    const out = run([yes, gone]);
    expect(out).toEqual([yes]);
  });
  it('never makes a day with no target done', () => {
    const out = tickEvents(
      () => true,
      () => null,
      [ev('2026-12-06', 99)],
    );
    expect(out).toEqual([]);
  });
  it('feeds weekly figures: a times-a-week habit counts the days that reached the target', () => {
    const v: AmountVersion = { ...version(8), rule: 'times_per_week', times_per_week: 2 };
    const events = tickEvents(
      () => true,
      () => 8,
      [ev('2026-12-01', 8), ev('2026-12-02', 3), ev('2026-12-03', 9)],
    );
    expect(weeklyProgress([v], events, 'q', '2026-12-03', 1, '2026-12-06')).toMatchObject({
      done: 2,
      target: 2,
      hit: true,
    });
  });
});

describe('units and typed amounts', () => {
  it('compares units ignoring case and outer spaces, and never an empty one', () => {
    expect(sameUnit('Min', ' min ')).toBe(true);
    expect(sameUnit('min', 'minutes')).toBe(false);
    expect(sameUnit('', '')).toBe(false);
    expect(sameUnit(null, 'min')).toBe(false);
  });
  it.each([
    ['', 'empty'],
    ['0', 'low'],
    ['-3', 'low'],
    ['2.5', 'fraction'],
    ['abc', 'fraction'],
    ['1000001', 'high'],
    ['1,000,000', null],
    [' 8 ', null],
  ])('amountError(%j)', (text, error) => {
    expect(amountError(text)).toBe(error);
  });
  it('parses grouped digits', () => {
    expect(parseAmount('1,250')).toBe(1250);
  });
});
