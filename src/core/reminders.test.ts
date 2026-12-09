import { describe, expect, it } from 'vitest';
import {
  REMINDER_WINDOW_MIN,
  dueReminders,
  eventDays,
  instantOf,
  isTimeZone,
  localDateIn,
  reminderKey,
  type ReminderHabit,
} from './reminders';
import type { CheckinEvent, ScheduleVersion } from './habits';

const daily = (from = '2026-01-01'): ScheduleVersion => ({
  id: 's1',
  created_hlc: '000000000001-0000-a',
  effective_from: from,
  rule: 'daily',
  times_per_week: null,
  days: null,
  deleted_at: null,
});
const habit = (over: Partial<ReminderHabit> = {}): ReminderHabit => ({
  id: 'h1',
  reminder_time: '18:00',
  reminder_enabled: true,
  archived: false,
  deleted_at: null,
  schedules: [daily()],
  ...over,
});
const tick = (date: string, action: 'add' | 'remove' = 'add', hlc = 1): CheckinEvent => ({
  id: `c${hlc}`,
  habit_id: 'h1',
  local_date: date,
  action,
  created_hlc: `00000000000${hlc}-0000-a`,
  deleted_at: null,
});
const due = (
  now: string,
  over: Partial<Parameters<typeof dueReminders>[0]> = {},
  timeZone = 'Africa/Accra',
) =>
  dueReminders({
    now: new Date(now),
    timeZone,
    habits: [habit()],
    events: [],
    sundayNudge: false,
    subscriptionId: 'd1',
    ...over,
  });

describe('local time', () => {
  it('reads a date in a zone and knows a bad zone', () => {
    expect(localDateIn(new Date('2026-12-09T23:30:00Z'), 'Asia/Tokyo')).toBe('2026-12-10');
    expect(localDateIn(new Date('2026-12-09T23:30:00Z'), 'America/Los_Angeles')).toBe('2026-12-09');
    expect(isTimeZone('Africa/Accra')).toBe(true);
    expect(isTimeZone('Mars/Olympus')).toBe(false);
  });

  it('finds the instant of a wall time, across offsets', () => {
    expect(new Date(instantOf('2026-12-09', '18:00', 'Africa/Accra')).toISOString()).toBe(
      '2026-12-09T18:00:00.000Z',
    );
    expect(new Date(instantOf('2026-12-09', '18:00', 'Asia/Kolkata')).toISOString()).toBe(
      '2026-12-09T12:30:00.000Z',
    );
    expect(new Date(instantOf('2026-07-01', '18:00', 'America/New_York')).toISOString()).toBe(
      '2026-07-01T22:00:00.000Z',
    );
  });

  it('takes the first of a time that happens twice, and the next moment of one that is skipped', () => {
    // New York: clocks go forward 2026-03-08 02:00 -> 03:00, back 2026-11-01 02:00 -> 01:00.
    expect(new Date(instantOf('2026-11-01', '01:30', 'America/New_York')).toISOString()).toBe(
      '2026-11-01T05:30:00.000Z',
    );
    expect(new Date(instantOf('2026-03-08', '02:30', 'America/New_York')).toISOString()).toBe(
      '2026-03-08T07:30:00.000Z',
    );
  });

  it('lists the days of check-ins a sweep reads', () => {
    expect(eventDays(new Date('2026-12-09T00:10:00Z'), 'Asia/Tokyo')).toEqual([
      '2026-12-02',
      '2026-12-09',
    ]);
  });
});

describe('habit reminders', () => {
  it('is due at its time and for the window after it, not before or after', () => {
    expect(due('2026-12-09T17:59:59Z')).toEqual([]);
    expect(due('2026-12-09T18:00:00Z')).toEqual([
      { kind: 'habit', refId: 'h1', localDate: '2026-12-09' },
    ]);
    expect(due(`2026-12-09T18:${REMINDER_WINDOW_MIN - 1}:59Z`)).toHaveLength(1);
    expect(due(`2026-12-09T18:${REMINDER_WINDOW_MIN}:00Z`)).toEqual([]);
  });

  it('uses the device time zone', () => {
    expect(due('2026-12-09T18:00:00Z', {}, 'Asia/Kolkata')).toEqual([]);
    expect(due('2026-12-09T12:30:00Z', {}, 'Asia/Kolkata')).toHaveLength(1);
  });

  it('is not sent when the habit is done that day, but a removed tick is not done', () => {
    expect(due('2026-12-09T18:05:00Z', { events: [tick('2026-12-09')] })).toEqual([]);
    expect(
      due('2026-12-09T18:05:00Z', {
        events: [tick('2026-12-09'), tick('2026-12-09', 'remove', 2)],
      }),
    ).toHaveLength(1);
    expect(due('2026-12-09T18:05:00Z', { events: [tick('2026-12-08')] })).toHaveLength(1);
  });

  it('is not sent when the habit is off, archived, deleted, has no time or is not due that day', () => {
    for (const over of [
      { reminder_enabled: false },
      { archived: true },
      { deleted_at: '2026-12-01T00:00:00Z' },
      { reminder_time: null },
      { reminder_time: '6pm' },
      { schedules: [] },
      { schedules: [daily('2026-12-10')] },
      { schedules: [{ ...daily(), rule: 'set_days' as const, days: [1, 2] as never }] },
    ])
      expect(due('2026-12-09T18:05:00Z', { habits: [habit(over)] }), JSON.stringify(over)).toEqual(
        [],
      );
    // 2026-12-09 is a Wednesday.
    expect(
      due('2026-12-09T18:05:00Z', {
        habits: [habit({ schedules: [{ ...daily(), rule: 'set_days', days: [3] as never }] })],
      }),
    ).toHaveLength(1);
  });

  it('is sent at most once: a claimed reminder is not returned again', () => {
    const first = due('2026-12-09T18:00:00Z')[0]!;
    const sent = new Set([reminderKey('d1', first)]);
    expect(due('2026-12-09T18:01:00Z', { sent })).toEqual([]);
    // Another device has its own ledger entry.
    expect(due('2026-12-09T18:01:00Z', { sent, subscriptionId: 'd2' })).toHaveLength(1);
    // Tomorrow is a new day.
    expect(due('2026-12-10T18:01:00Z', { sent })).toHaveLength(1);
  });

  it('catches up inside the window only: a sweep that was down sends nothing stale', () => {
    // Sweeps at 18:00 to 18:14 each find it (the ledger stops repeats); a sweep after the outage at 19:00 finds none.
    for (let m = 0; m < REMINDER_WINDOW_MIN; m++)
      expect(due(`2026-12-09T18:${String(m).padStart(2, '0')}:30Z`)).toHaveLength(1);
    expect(due('2026-12-09T19:00:00Z')).toEqual([]);
    expect(due('2026-12-09T23:59:00Z')).toEqual([]);
  });

  it('returns one reminder per habit however many sweeps overlap, and many habits at once', () => {
    const habits = [habit(), habit({ id: 'h2', reminder_time: '18:05' })];
    const got = due('2026-12-09T18:06:00Z', { habits });
    expect(got.map((r) => r.refId)).toEqual(['h1', 'h2']);
  });

  it('handles a window that crosses local midnight', () => {
    const habits = [habit({ reminder_time: '23:55' })];
    expect(due('2026-12-10T00:05:00Z', { habits })).toEqual([
      { kind: 'habit', refId: 'h1', localDate: '2026-12-09' },
    ]);
    // Done on the 9th: the 10th's early minutes don't ask again.
    expect(due('2026-12-10T00:05:00Z', { habits, events: [tick('2026-12-09')] })).toEqual([]);
  });

  it('survives daylight saving: skipped and repeated local times', () => {
    const ny = 'America/New_York';
    const skipped = [habit({ reminder_time: '02:30' })];
    // 02:30 does not exist on 2026-03-08: it goes out shifted by the gap, at 03:30 EDT = 07:30Z.
    expect(due('2026-03-08T07:00:00Z', { habits: skipped }, ny)).toEqual([]);
    expect(due('2026-03-08T07:30:00Z', { habits: skipped }, ny)).toHaveLength(1);
    expect(due('2026-03-08T07:50:00Z', { habits: skipped }, ny)).toEqual([]);
    const repeated = [habit({ reminder_time: '01:30' })];
    // 01:30 happens twice on 2026-11-01: the window is the first one only (05:30Z), never again at 06:30Z.
    expect(due('2026-11-01T05:35:00Z', { habits: repeated }, ny)).toHaveLength(1);
    expect(due('2026-11-01T06:35:00Z', { habits: repeated }, ny)).toEqual([]);
    // An ordinary 18:00 the same weeks lands on the right UTC hour either side.
    expect(due('2026-03-07T23:00:00Z', {}, ny)).toHaveLength(1);
    expect(due('2026-03-08T22:00:00Z', {}, ny)).toHaveLength(1);
  });

  it('every day of a times-a-week habit is due until it is done that day', () => {
    const habits = [
      habit({ schedules: [{ ...daily(), rule: 'times_per_week', times_per_week: 3 }] }),
    ];
    expect(due('2026-12-09T18:00:00Z', { habits })).toHaveLength(1);
  });

  describe('a times-a-week habit once its target is met', () => {
    const tpw = (n: number, over: Partial<ScheduleVersion> = {}): ScheduleVersion => ({
      ...daily(),
      rule: 'times_per_week',
      times_per_week: n,
      ...over,
    });
    // Monday 2026-12-07 to Sunday 2026-12-13; 2026-12-09 is a Wednesday.
    const ticks = (...days: string[]) => days.map((d, i) => tick(d, 'add', i + 1));
    const at = (day: string, habits: ReminderHabit[], events: CheckinEvent[], weekStart?: 1 | 7) =>
      due(`${day}T18:00:00Z`, { habits, events, ...(weekStart ? { weekStart } : {}) });

    it('reminds while the week is short of its target and stops for the rest of the week once met', () => {
      const habits = [habit({ schedules: [tpw(2)] })];
      expect(at('2026-12-09', habits, ticks('2026-12-07'))).toHaveLength(1);
      const met = ticks('2026-12-07', '2026-12-08');
      expect(at('2026-12-09', habits, met)).toEqual([]);
      expect(at('2026-12-13', habits, met)).toEqual([]);
      // The next week starts again.
      expect(at('2026-12-14', habits, met)).toHaveLength(1);
    });

    it('counts a removed tick as not done', () => {
      const habits = [habit({ schedules: [tpw(2)] })];
      const events = [...ticks('2026-12-07', '2026-12-08'), tick('2026-12-08', 'remove', 9)];
      expect(at('2026-12-09', habits, events)).toHaveLength(1);
    });

    it('follows the user week start', () => {
      const habits = [habit({ schedules: [tpw(2)] })];
      const met = ticks('2026-12-07', '2026-12-08');
      // Sunday 12-13 starts a new week for a Sunday-start user, so the Monday ticks no longer count.
      expect(at('2026-12-13', habits, met, 7)).toHaveLength(1);
      expect(at('2026-12-13', habits, met, 1)).toEqual([]);
    });

    it('does not apply to daily or set-days habits, which are due every due day until done', () => {
      expect(at('2026-12-09', [habit()], ticks('2026-12-07', '2026-12-08'))).toHaveLength(1);
    });

    it('judges a week cut short by a schedule change as Today does', () => {
      // Target 3 until Tuesday; from Wednesday 12-09 it is 2 a week. Two ticks meet the new rule.
      const swapped = habit({
        schedules: [
          tpw(3),
          tpw(2, { id: 's2', effective_from: '2026-12-09', created_hlc: '000000000002-0000-a' }),
        ],
      });
      expect(at('2026-12-09', [swapped], ticks('2026-12-07'))).toHaveLength(1);
      expect(at('2026-12-10', [swapped], ticks('2026-12-07', '2026-12-08'))).toEqual([]);
      // Raised later in the week: the target in force that day applies, so earlier ticks may fall short.
      const raised = habit({
        schedules: [
          tpw(2),
          tpw(4, { id: 's2', effective_from: '2026-12-10', created_hlc: '000000000002-0000-a' }),
        ],
      });
      expect(at('2026-12-09', [raised], ticks('2026-12-07', '2026-12-08'))).toEqual([]);
      expect(at('2026-12-10', [raised], ticks('2026-12-07', '2026-12-08'))).toHaveLength(1);
    });

    it('a habit that became times-a-week mid-week, or stopped being one, follows the rule of that day', () => {
      // Daily until Tuesday, then 2 a week from Wednesday: Monday and Tuesday ticks were due days and count.
      const toTpw = habit({
        schedules: [
          daily(),
          tpw(2, { id: 's2', effective_from: '2026-12-09', created_hlc: '000000000002-0000-a' }),
        ],
      });
      expect(at('2026-12-10', [toTpw], ticks('2026-12-07', '2026-12-08'))).toEqual([]);
      // Times-a-week until Tuesday, daily from Wednesday: the daily rule is in force, so it keeps reminding.
      const toDaily = habit({
        schedules: [tpw(1), daily('2026-12-09')],
      });
      expect(at('2026-12-10', [toDaily], ticks('2026-12-07'))).toHaveLength(1);
    });
  });
});

describe('the Sunday nudge', () => {
  it('is due on a local Sunday at 19:00 only when on', () => {
    // 2026-12-06 is a Sunday.
    expect(due('2026-12-06T19:00:00Z', { habits: [], sundayNudge: true })).toEqual([
      { kind: 'sunday', refId: 'sunday', localDate: '2026-12-06' },
    ]);
    expect(due('2026-12-06T19:00:00Z', { habits: [], sundayNudge: false })).toEqual([]);
    expect(due('2026-12-09T19:00:00Z', { habits: [], sundayNudge: true })).toEqual([]);
    expect(due('2026-12-06T18:59:00Z', { habits: [], sundayNudge: true })).toEqual([]);
    expect(due('2026-12-06T19:15:00Z', { habits: [], sundayNudge: true })).toEqual([]);
  });

  it('follows the device zone and is sent once', () => {
    // 19:00 on Sunday in Tokyo is 10:00Z.
    const got = due('2026-12-06T10:02:00Z', { habits: [], sundayNudge: true }, 'Asia/Tokyo');
    expect(got).toHaveLength(1);
    const sent = new Set([reminderKey('d1', got[0]!)]);
    expect(
      due('2026-12-06T10:03:00Z', { habits: [], sundayNudge: true, sent }, 'Asia/Tokyo'),
    ).toEqual([]);
  });
});
