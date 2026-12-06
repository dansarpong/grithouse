import { afterEach, describe, expect, it } from 'vitest';
import {
  addDays,
  canLogOn,
  dayProgress,
  dayState,
  daysBetween,
  isDue,
  lastLoggableDay,
  localDateOf,
  sameRule,
  scheduleInForce,
  stripDates,
  weekDates,
  weekdayOf,
  weeklyProgress,
  weekStartOf,
  type ScheduleInput,
  type ScheduleVersion,
} from './habits';
import type { Checkin } from './types';

// The core has no Node types; the timezone tests reach the runtime's env through globalThis.
const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } })
  .process.env;

let n = 0;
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
const ev = (
  local_date: string,
  action: Checkin['action'],
  created_hlc: string,
  habit_id = 'h1',
): Pick<Checkin, 'id' | 'habit_id' | 'local_date' | 'action' | 'created_hlc' | 'deleted_at'> => ({
  id: `e${++n}`,
  habit_id,
  local_date,
  action,
  created_hlc,
  deleted_at: null,
});

// Mon 30 Nov 2026 ... Sun 6 Dec 2026.
const MON = '2026-11-30';
const SUN = '2026-12-06';

describe('dates', () => {
  it('works on calendar days across month and year ends and leap days', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(daysBetween('2026-02-27', '2026-03-02')).toBe(3);
  });

  it('numbers weekdays Monday 1 to Sunday 7', () => {
    expect(weekdayOf(MON)).toBe(1);
    expect(weekdayOf(SUN)).toBe(7);
  });

  it('finds the week start, Monday by default and from settings otherwise', () => {
    expect(weekStartOf(SUN)).toBe(MON);
    expect(weekStartOf(MON)).toBe(MON);
    expect(weekStartOf(SUN, 7)).toBe(SUN);
    expect(weekStartOf('2026-12-05', 7)).toBe('2026-11-29');
    expect(weekDates(SUN, 7)[0]).toBe(SUN);
    expect(weekDates(SUN)).toHaveLength(7);
  });

  it('shows today and the six days before it', () => {
    expect(stripDates(SUN)).toEqual([
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
    ]);
  });

  it('allows logging today and the 6 days before it, never the future or day 7', () => {
    expect(canLogOn(SUN, SUN)).toBe(true);
    expect(canLogOn(MON, SUN)).toBe(true);
    expect(canLogOn(addDays(SUN, -6), SUN)).toBe(true);
    expect(canLogOn(addDays(SUN, -7), SUN)).toBe(false);
    expect(canLogOn(addDays(SUN, 1), SUN)).toBe(false);
    expect(stripDates(SUN).every((d) => canLogOn(d, SUN))).toBe(true);
    expect(lastLoggableDay('2026-12-03')).toBe('2026-12-09');
  });
});

describe('local date and timezone', () => {
  const tz = env.TZ;
  afterEach(() => {
    if (tz === undefined) delete env.TZ;
    else env.TZ = tz;
  });

  it('is the date on the wall where the check-in was made', () => {
    env.TZ = 'Pacific/Auckland';
    expect(localDateOf(new Date(2026, 11, 6, 0, 5))).toBe('2026-12-06');
    expect(localDateOf(new Date(2026, 11, 6, 23, 55))).toBe('2026-12-06');
    env.TZ = 'America/Los_Angeles';
    expect(localDateOf(new Date(2026, 11, 6, 0, 5))).toBe('2026-12-06');
    expect(localDateOf(new Date(2026, 11, 6, 23, 55))).toBe('2026-12-06');
  });

  it('turns over at local midnight, not UTC midnight', () => {
    env.TZ = 'Pacific/Kiritimati';
    const instant = new Date('2026-12-06T10:30:00Z');
    expect(localDateOf(instant)).toBe('2026-12-07');
    env.TZ = 'Pacific/Pago_Pago';
    expect(localDateOf(instant)).toBe('2026-12-05');
  });

  it('counts calendar days across daylight-saving changes', () => {
    // 8 March 2026 is 23 hours long in New York; 1 November is 25.
    env.TZ = 'America/New_York';
    expect(new Date(2026, 2, 9).getTime() - new Date(2026, 2, 8).getTime()).toBe(23 * 3_600_000);
    expect(addDays('2026-03-07', 1)).toBe('2026-03-08');
    expect(addDays('2026-03-07', 2)).toBe('2026-03-09');
    expect(daysBetween('2026-03-07', '2026-03-09')).toBe(2);
    expect(addDays('2026-10-31', 2)).toBe('2026-11-02');
    expect(daysBetween('2026-10-31', '2026-11-02')).toBe(2);
    expect(weekDates('2026-11-01').map((d) => d.slice(5))).toEqual([
      '10-26',
      '10-27',
      '10-28',
      '10-29',
      '10-30',
      '10-31',
      '11-01',
    ]);
    expect(stripDates('2026-03-09')[0]).toBe('2026-03-03');
    env.TZ = 'Europe/London';
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
    expect(daysBetween('2026-10-24', '2026-10-26')).toBe(2);
  });

  it('keeps the date of a wall-clock time that a change skips or repeats', () => {
    env.TZ = 'America/New_York';
    expect(localDateOf(new Date(2026, 2, 8, 2, 30))).toBe('2026-03-08');
    expect(localDateOf(new Date(2026, 10, 1, 1, 30))).toBe('2026-11-01');
    expect(localDateOf(new Date('2026-11-01T06:30:00Z'))).toBe('2026-11-01');
    expect(localDateOf(new Date('2026-11-01T04:30:00Z'))).toBe('2026-11-01');
    expect(localDateOf(new Date('2026-11-01T03:30:00Z'))).toBe('2026-10-31');
  });

  it('keeps a stored check-in on its date whatever timezone the device moves to', () => {
    env.TZ = 'Europe/London';
    const events = [ev('2026-12-03', 'add', 'a')];
    env.TZ = 'Pacific/Auckland';
    expect(dayState(events, 'h1', '2026-12-03')).toBe('done');
    expect(dayState(events, 'h1', '2026-12-04')).toBe('not_done');
  });
});

describe('schedule in force', () => {
  it('is the newest version on or before the day', () => {
    const daily = sched('2026-11-01', 'daily');
    const three = sched('2026-12-03', 'times_per_week', { times_per_week: 3 });
    expect(scheduleInForce([three, daily], '2026-12-02')).toBe(daily);
    expect(scheduleInForce([three, daily], '2026-12-03')).toBe(three);
    expect(scheduleInForce([daily, three], SUN)).toBe(three);
  });

  it('is nothing before the first version, so the habit is not due then', () => {
    const daily = sched('2026-12-03', 'daily');
    expect(scheduleInForce([daily], '2026-12-02')).toBeNull();
    expect(isDue([daily], '2026-12-02')).toBe(false);
    expect(isDue([daily], '2026-12-03')).toBe(true);
  });

  it('lets the later stamp win when a habit is edited twice in one day', () => {
    const first = sched('2026-12-03', 'daily', { created_hlc: '0001' });
    const second = sched('2026-12-03', 'set_days', { created_hlc: '0002', days: [1] });
    expect(scheduleInForce([second, first], SUN)).toBe(second);
    expect(scheduleInForce([first, second], SUN)).toBe(second);
  });

  it('ignores a deleted version', () => {
    const daily = sched('2026-11-01', 'daily');
    const gone = sched('2026-12-03', 'daily', { deleted_at: '2026-12-04T00:00:00Z' });
    expect(scheduleInForce([daily, gone], SUN)).toBe(daily);
  });

  it('judges each past day by the rule in force then, when set days change mid-week', () => {
    const monWed = sched('2026-11-01', 'set_days', { days: [1, 3] });
    const friSat = sched('2026-12-04', 'set_days', { days: [5, 6] });
    const v = [monWed, friSat];
    expect(isDue(v, MON)).toBe(true);
    expect(isDue(v, '2026-12-02')).toBe(true);
    expect(isDue(v, '2026-12-04')).toBe(true);
    expect(isDue(v, '2026-12-05')).toBe(true);
    // Under the old rule Friday wasn't a day; under the new one Monday isn't. Past days keep the old.
    expect(isDue([monWed], '2026-12-04')).toBe(false);
    expect(isDue(v, '2026-12-03')).toBe(false);
  });
});

describe('is due', () => {
  it('lists a daily habit every day', () => {
    const v = [sched('2026-11-01', 'daily')];
    for (const d of weekDates(SUN)) expect(isDue(v, d)).toBe(true);
  });

  it('lists a set-days habit only on its days', () => {
    const v = [sched('2026-11-01', 'set_days', { days: [2, 4, 7] })];
    expect(weekDates(SUN).filter((d) => isDue(v, d))).toEqual([
      '2026-12-01',
      '2026-12-03',
      '2026-12-06',
    ]);
  });

  it('lists a times-a-week habit every day of its week', () => {
    const v = [sched('2026-11-01', 'times_per_week', { times_per_week: 3 })];
    for (const d of weekDates(SUN)) expect(isDue(v, d)).toBe(true);
  });
});

describe('day state', () => {
  it('is not done with no events', () => {
    expect(dayState([], 'h1', SUN)).toBe('not_done');
  });

  it('is the latest add or remove, whatever order they arrive in', () => {
    const add = ev(SUN, 'add', '0001');
    const remove = ev(SUN, 'remove', '0002');
    const again = ev(SUN, 'add', '0003');
    expect(dayState([add], 'h1', SUN)).toBe('done');
    expect(dayState([add, remove], 'h1', SUN)).toBe('not_done');
    expect(dayState([remove, again, add], 'h1', SUN)).toBe('done');
    expect(dayState([again, remove, add].reverse(), 'h1', SUN)).toBe('done');
  });

  it('merges two offline devices by stamp, not by arrival', () => {
    const phoneAdd = ev(SUN, 'add', '0005');
    const laptopRemove = ev(SUN, 'remove', '0004');
    expect(dayState([laptopRemove, phoneAdd], 'h1', SUN)).toBe('done');
    expect(dayState([phoneAdd, laptopRemove], 'h1', SUN)).toBe('done');
  });

  it('keeps habits and days apart and skips tombstoned events', () => {
    const other = ev(SUN, 'add', '0009', 'h2');
    const yesterday = ev(addDays(SUN, -1), 'add', '0009');
    const dead = { ...ev(SUN, 'add', '0010'), deleted_at: '2026-12-06T00:00:00Z' };
    expect(dayState([other, yesterday, dead], 'h1', SUN)).toBe('not_done');
  });
});

describe('weekly progress', () => {
  it('counts ticks against N a week, on any day', () => {
    const v = [sched('2026-11-01', 'times_per_week', { times_per_week: 4 })];
    const events = [MON, '2026-12-02', '2026-12-05'].map((d, i) => ev(d, 'add', `0${i}`));
    expect(weeklyProgress(v, events, 'h1', SUN)).toEqual({ done: 3, target: 4, hit: false });
    events.push(ev(SUN, 'add', '09'));
    expect(weeklyProgress(v, events, 'h1', SUN)).toEqual({ done: 4, target: 4, hit: true });
  });

  it('does not count a removed tick or a tick from another week', () => {
    const v = [sched('2026-11-01', 'times_per_week', { times_per_week: 2 })];
    const events = [
      ev(MON, 'add', '01'),
      ev(MON, 'remove', '02'),
      ev('2026-11-29', 'add', '03'),
      ev(SUN, 'add', '04'),
    ];
    expect(weeklyProgress(v, events, 'h1', SUN)).toEqual({ done: 1, target: 2, hit: false });
  });

  it('uses the whole week as the target for a daily habit', () => {
    const v = [sched('2026-11-01', 'daily')];
    const events = [ev(MON, 'add', '01'), ev('2026-12-01', 'add', '02')];
    expect(weeklyProgress(v, events, 'h1', SUN)).toEqual({ done: 2, target: 7, hit: false });
  });

  it('uses the number of set days as the target', () => {
    const v = [sched('2026-11-01', 'set_days', { days: [1, 3, 5] })];
    const events = [ev(MON, 'add', '01'), ev('2026-12-01', 'add', '02')];
    // Tuesday isn't a set day: it can't be ticked from Today and doesn't count.
    expect(weeklyProgress(v, events, 'h1', SUN)).toEqual({ done: 1, target: 3, hit: false });
  });

  it('follows the week start from settings', () => {
    const v = [sched('2026-11-01', 'times_per_week', { times_per_week: 2 })];
    const events = [ev('2026-12-05', 'add', '01'), ev(SUN, 'add', '02')];
    expect(weeklyProgress(v, events, 'h1', SUN, 1).done).toBe(2);
    expect(weeklyProgress(v, events, 'h1', SUN, 7).done).toBe(1);
    expect(weeklyProgress(v, events, 'h1', '2026-12-05', 6).done).toBe(2);
  });

  it('takes a week target from the rule in force on its last day, whichever day is viewed', () => {
    const v = [
      sched('2026-11-01', 'daily'),
      sched('2026-12-03', 'times_per_week', { times_per_week: 2 }),
    ];
    const events = [ev(MON, 'add', '01'), ev('2026-12-01', 'add', '02')];
    // The week ended on Sunday under "2 a week", and the two earlier ticks still count.
    for (const day of weekDates(SUN))
      expect(weeklyProgress(v, events, 'h1', day, 1, SUN)).toEqual({
        done: 2,
        target: 2,
        hit: true,
      });
    expect(weeklyProgress(v, events, 'h1', '2026-12-01')).toEqual({
      done: 2,
      target: 2,
      hit: true,
    });
  });

  it('caps the rule at today while the week is still running', () => {
    const v = [
      sched('2026-11-01', 'daily'),
      sched('2026-12-03', 'times_per_week', { times_per_week: 2 }),
    ];
    const events = [ev(MON, 'add', '01'), ev('2026-12-01', 'add', '02')];
    // On Tuesday the change on Thursday doesn't exist yet: the daily rule's 7 applies to the whole week.
    for (const day of weekDates(SUN))
      expect(weeklyProgress(v, events, 'h1', day, 1, '2026-12-01')).toEqual({
        done: 2,
        target: 7,
        hit: false,
      });
    // From Thursday the new rule is the one that counts.
    expect(weeklyProgress(v, events, 'h1', MON, 1, '2026-12-03').target).toBe(2);
  });

  it('judges a week where set days change by what was due each day', () => {
    const v = [
      sched('2026-11-01', 'set_days', { days: [1, 3] }),
      sched('2026-12-04', 'set_days', { days: [5, 6, 7] }),
    ];
    const events = [ev(MON, 'add', '01'), ev('2026-12-04', 'add', '02')];
    // Due: Mon, Wed (old rule) and Fri, Sat, Sun (new rule); the Friday tick counts under the new one.
    expect(weeklyProgress(v, events, 'h1', SUN)).toEqual({ done: 2, target: 5, hit: false });
    expect(weeklyProgress(v, events, 'h1', MON).target).toBe(5);
  });

  it('has no target before the habit has a schedule', () => {
    const v = [sched('2026-12-04', 'daily')];
    expect(weeklyProgress(v, [], 'h1', '2026-12-02', 1, '2026-12-02')).toEqual({
      done: 0,
      target: 0,
      hit: false,
    });
  });
});

describe('day progress', () => {
  it('counts the habits due and done on a day, each under its own schedule', () => {
    const habits = [
      { id: 'h1', schedules: [sched('2026-11-01', 'daily')] },
      { id: 'h2', schedules: [sched('2026-11-01', 'set_days', { days: [1] })] },
      { id: 'h3', schedules: [sched('2026-12-05', 'daily')] },
    ];
    const events = [ev(MON, 'add', '1', 'h1'), ev(MON, 'add', '2', 'h2')];
    expect(dayProgress(habits, events, MON)).toEqual({ done: 2, due: 2 });
    expect(dayProgress(habits, events, '2026-12-02')).toEqual({ done: 0, due: 1 });
    expect(dayProgress(habits, events, SUN)).toEqual({ done: 0, due: 2 });
  });
});

describe('same rule', () => {
  it('ignores day order and unrelated fields', () => {
    const a: ScheduleInput = { rule: 'set_days', times_per_week: null, days: [3, 1] };
    expect(sameRule({ ...a, days: [3, 1] }, { ...a, days: [1, 3] })).toBe(true);
    expect(sameRule(a, { ...a, days: [1, 2] })).toBe(false);
    expect(
      sameRule(
        { rule: 'times_per_week', times_per_week: 3, days: null },
        { rule: 'times_per_week', times_per_week: 4, days: null },
      ),
    ).toBe(false);
    expect(
      sameRule(
        { rule: 'daily', times_per_week: null, days: null },
        { rule: 'daily', times_per_week: 3, days: null },
      ),
    ).toBe(true);
    expect(sameRule(null, { rule: 'daily', times_per_week: null, days: null })).toBe(false);
  });
});
