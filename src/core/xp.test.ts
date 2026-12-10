import { describe, expect, it } from 'vitest';
import { addDays } from './habits';
import type { ScheduleVersion } from './habits';
import { levelName } from './level-names';
import { droppedKey, parsePrefs } from './prefs';
import {
  computeXp,
  firstXpDay,
  levelAt,
  levelStart,
  rowXpNote,
  xpToday,
  xpAtLevel,
  xpSpanDays,
  type TickDay,
  type XpInput,
} from './xp';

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

// 2026-12-07 is a Monday.
const MON = '2026-12-07';
const day = (n: number) => addDays(MON, n);
const link = (habit_id: string, linked_on: string, unlinked_on: string | null = null) => ({
  id: `${habit_id}${linked_on}`,
  habit_id,
  goal_id: 'g',
  linked_on,
  unlinked_on,
  deleted_at: null,
});

function input(over: Partial<XpInput> = {}): XpInput {
  return {
    ticks: [],
    schedulesOf: () => [sched('daily')],
    links: [],
    moodDates: [],
    weekStart: 1,
    today: day(6),
    ...over,
  };
}
const tick = (habit_id: string, n: number): TickDay => ({ habit_id, local_date: day(n) });

describe('computeXp', () => {
  it('is zero with nothing logged', () => {
    expect(computeXp(input())).toEqual({
      total: 0,
      ticks: 0,
      linked: 0,
      weeks: 0,
      moods: 0,
      reviews: 0,
      tasks: 0,
      journal: 0,
      quests: 0,
    });
  });

  it('pays 5 per day with a journal entry, once, from its event', () => {
    const ev = (ref_id: string, local_date = day(0)) => ({ ref_id, local_date });
    expect(
      computeXp(input({ journalEvents: [ev('d1'), ev('d1', day(1)), ev('d2')] })),
    ).toMatchObject({
      total: 10,
      journal: 2,
    });
  });

  it('pays 10 for a tick and 15 when a link was in force that day', () => {
    expect(computeXp(input({ ticks: [tick('a', 0)] })).total).toBe(10);
    const linked = computeXp(input({ ticks: [tick('a', 0)], links: [link('a', day(0))] }));
    expect(linked.total).toBe(15);
    expect(linked.linked).toBe(1);
  });

  it('judges the link by the day of the tick, not by today', () => {
    const links = [link('a', day(2), day(4))];
    const r = computeXp(
      input({ ticks: [tick('a', 1), tick('a', 2), tick('a', 3), tick('a', 4)], links }),
    );
    // The day it was closed still counts.
    expect(r.linked).toBe(3);
    expect(r.total).toBe(10 + 3 * 15);
  });

  it('counts a (habit, day) once however often it was added', () => {
    expect(computeXp(input({ ticks: [tick('a', 0), tick('a', 0), tick('a', 0)] })).total).toBe(10);
  });

  it('pays 50 when the ticks ever added meet the weekly target, once per habit and week', () => {
    const schedulesOf = () => [sched('times_per_week', { times_per_week: 3 })];
    const two = computeXp(input({ schedulesOf, ticks: [tick('a', 0), tick('a', 1)] }));
    expect(two.weeks).toBe(0);
    const three = computeXp(
      input({ schedulesOf, ticks: [tick('a', 0), tick('a', 1), tick('a', 2)] }),
    );
    expect(three.weeks).toBe(1);
    expect(three.total).toBe(30 + 50);
    const more = computeXp(input({ schedulesOf, ticks: [0, 1, 2, 3, 4].map((n) => tick('a', n)) }));
    expect(more.weeks).toBe(1);
  });

  it('pays the bonus for each week and each habit separately', () => {
    const schedulesOf = () => [sched('times_per_week', { times_per_week: 1 })];
    const r = computeXp(
      input({ schedulesOf, ticks: [tick('a', 0), tick('a', 8), tick('b', 0)], today: day(13) }),
    );
    expect(r.weeks).toBe(3);
  });

  it('judges a daily habit by every due day', () => {
    const all = [0, 1, 2, 3, 4, 5, 6].map((n) => tick('a', n));
    expect(computeXp(input({ ticks: all.slice(0, 6) })).weeks).toBe(0);
    expect(computeXp(input({ ticks: all })).weeks).toBe(1);
  });

  it('gives no bonus to a habit with no schedule', () => {
    const r = computeXp(input({ schedulesOf: () => [], ticks: [tick('a', 0)] }));
    expect(r.weeks).toBe(0);
    expect(r.total).toBe(10);
  });

  it('pays 25 for each week reviewed on a Sunday, once per week', () => {
    const r = computeXp(input({ reviews: [day(-7), day(-7), day(0)] }));
    expect(r.reviews).toBe(2);
    expect(r.total).toBe(50);
  });

  it('keeps a review paid whatever the week start, and adds nothing without one', () => {
    const reviews = [day(-7)];
    expect(computeXp(input({ reviews, weekStart: 1 })).total).toBe(25);
    expect(computeXp(input({ reviews, weekStart: 7 })).total).toBe(25);
    expect(computeXp(input({})).reviews).toBe(0);
  });

  it('pays 5 for each day with a mood, once', () => {
    const r = computeXp(input({ moodDates: [day(0), day(0), day(1)] }));
    expect(r.total).toBe(10);
    expect(r.moods).toBe(2);
    expect(firstXpDay({ ticks: [], moodDates: [day(1), day(0)] })).toBe(day(0));
  });

  it('never shrinks when a tick is undone or a link is closed later', () => {
    // The log keeps the add after an undo, so the input is the same; closing a link after the
    // day leaves the day covered.
    const before = computeXp(input({ ticks: [tick('a', 0)], links: [link('a', day(0))] }));
    const after = computeXp(input({ ticks: [tick('a', 0)], links: [link('a', day(0), day(3))] }));
    expect(after.total).toBe(before.total);
  });

  it('does not depend on the order of ticks or links', () => {
    const rnd = mulberry(7);
    for (let round = 0; round < 40; round++) {
      const ticks: TickDay[] = [];
      for (let i = 0; i < 25; i++)
        ticks.push(tick(rnd() < 0.5 ? 'a' : 'b', Math.floor(rnd() * 21)));
      const links = [link('a', day(Math.floor(rnd() * 10)), rnd() < 0.5 ? null : day(12))];
      const schedulesOf = (id: string) =>
        id === 'a' ? [sched('times_per_week', { times_per_week: 3 })] : [sched('daily')];
      const base = computeXp(input({ ticks, links, schedulesOf, today: day(21) }));
      const shuffled = [...ticks].sort(() => rnd() - 0.5);
      expect(computeXp(input({ ticks: shuffled, links, schedulesOf, today: day(21) }))).toEqual(
        base,
      );
    }
  });

  it('keeps a same-day unlink: the 15 stays 15', () => {
    const links = [link('a', day(0), day(2))];
    const r = computeXp(input({ ticks: [tick('a', 2)], links, today: day(2) }));
    expect(r.total).toBe(15);
  });

  it('keeps the 50 when the target is raised after the week hit', () => {
    const one = sched('times_per_week', { times_per_week: 1 });
    const two = sched('times_per_week', {
      id: 's2',
      times_per_week: 2,
      effective_from: day(3),
      created_hlc: '5',
    });
    const r = computeXp(
      input({
        schedulesOf: () => [one, two],
        ticks: [{ ...tick('a', 0), created_hlc: '3' }],
        today: day(5),
      }),
    );
    expect(r.weeks).toBe(1);
    expect(r.total).toBe(60);
  });

  it('keeps the 50 when the target is raised the same day, after the tick', () => {
    const one = sched('times_per_week', { times_per_week: 1, effective_from: day(0) });
    const two = sched('times_per_week', {
      id: 's2',
      times_per_week: 2,
      effective_from: day(0),
      created_hlc: '5',
    });
    const r = computeXp(
      input({
        schedulesOf: () => [one, two],
        ticks: [{ ...tick('a', 0), created_hlc: '3' }],
        today: day(0),
      }),
    );
    expect(r.weeks).toBe(1);
  });

  it('keeps the 50 when a set day is added after the week hit', () => {
    const mon = sched('set_days', { days: [1] });
    const monWed = sched('set_days', {
      id: 's2',
      days: [1, 3],
      effective_from: day(3),
      created_hlc: '5',
    });
    const r = computeXp(
      input({
        schedulesOf: () => [mon, monWed],
        ticks: [{ ...tick('a', 0), created_hlc: '3' }],
        today: day(5),
      }),
    );
    expect(r.weeks).toBe(1);
  });

  it('does not pay a week no moment of it hit', () => {
    const two = sched('times_per_week', { times_per_week: 2 });
    const r = computeXp(
      input({
        schedulesOf: () => [two],
        ticks: [{ ...tick('a', 0), created_hlc: '3' }],
        today: day(3),
      }),
    );
    expect(r.weeks).toBe(0);
  });

  it('never shrinks as days pass while schedules and ticks change', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const rnd = mulberry(seed);
      const versions: ScheduleVersion[] = [
        sched('times_per_week', { times_per_week: 2, created_hlc: '000000' }),
      ];
      const ticks: TickDay[] = [];
      let last = 0;
      for (let d = 0; d < 35; d++) {
        const at = (k: number) => String(100 + d * 10 + k).padStart(6, '0');
        const steps = Math.floor(rnd() * 4);
        for (let k = 0; k < steps; k++) {
          if (rnd() < 0.4) {
            const rule = rnd() < 0.4 ? 'times_per_week' : rnd() < 0.5 ? 'daily' : 'set_days';
            versions.push(
              sched(rule, {
                id: `v${d}${k}`,
                effective_from: day(d),
                created_hlc: at(k),
                times_per_week: rule === 'times_per_week' ? 1 + Math.floor(rnd() * 5) : null,
                days:
                  rule === 'set_days'
                    ? ([
                        1 + Math.floor(rnd() * 7),
                        1 + Math.floor(rnd() * 7),
                      ] as ScheduleVersion['days'])
                    : null,
              }),
            );
          } else
            ticks.push({
              ...tick('a', d - Math.floor(rnd() * Math.min(d, 7))),
              created_hlc: at(k),
            });
          const t = computeXp(input({ schedulesOf: () => versions, ticks, today: day(d) })).total;
          expect(t, `seed ${seed} day ${d}`).toBeGreaterThanOrEqual(last);
          last = t;
        }
      }
    }
  });

  it('only grows as more is logged', () => {
    const rnd = mulberry(11);
    const schedulesOf = () => [sched('times_per_week', { times_per_week: 2 })];
    let ticks: TickDay[] = [];
    let moodDates: string[] = [];
    let last = 0;
    for (let i = 0; i < 60; i++) {
      if (rnd() < 0.7) ticks = [...ticks, tick(rnd() < 0.5 ? 'a' : 'b', Math.floor(rnd() * 28))];
      else moodDates = [...moodDates, day(Math.floor(rnd() * 28))];
      const t = computeXp(input({ ticks, moodDates, schedulesOf, today: day(28) })).total;
      expect(t).toBeGreaterThanOrEqual(last);
      last = t;
    }
  });
});

describe('a cancelled week start', () => {
  // Wednesday 9 December: Sunday chosen, so the Monday week ends Saturday 12 December (6 days).
  const pending: [string, 1 | 2 | 3 | 4 | 5 | 6 | 7][] = [
    ['2000-01-01', 1],
    ['2026-12-13', 7],
  ];
  const hlc = (n: number) => `${n.toString(16).padStart(12, '0')}-0000-x`;
  const made = (n: number, stamp: number): TickDay => ({
    ...tick('h', n),
    created_hlc: hlc(stamp),
  });
  const sixDays = [0, 1, 2, 3, 4, 5].map((n) => made(n, 100 + n));
  const droppedAt = (list: typeof pending, at = 1000) => ({ list, at: hlc(at) });
  const base = (over: Partial<XpInput>) =>
    input({
      ticks: sixDays,
      schedulesOf: () => [sched('daily')],
      today: day(5),
      ...over,
    });

  it('pays the short week while the change is pending', () => {
    expect(computeXp(base({ weekStart: pending })).weeks).toBe(1);
  });

  it('keeps that week paid after the change is cancelled, once, and without a second bonus', () => {
    const before = computeXp(base({ weekStart: pending }));
    const after = computeXp(
      base({ weekStart: [['2000-01-01', 1]], weekStartsDropped: [droppedAt(pending)] }),
    );
    expect(after.weeks).toBe(1);
    expect(after.total).toBe(before.total);
    // With the full week later hit too, the Monday week is still one bonus.
    const full = computeXp(
      base({
        ticks: [...sixDays, made(6, 107)],
        weekStart: [['2000-01-01', 1]],
        weekStartsDropped: [droppedAt(pending)],
        today: day(6),
      }),
    );
    expect(full.weeks).toBe(1);
  });

  it('keeps every cancelled list: after four cancels the XP has not dropped', () => {
    const before = computeXp(base({ weekStart: pending })).total;
    const lists = [3, 4, 5, 6].map((d) => [
      ['2000-01-01', 1],
      [`2026-12-${20 + d}`, 7],
    ]);
    const raw: Record<string, unknown> = {};
    for (const l of [pending, ...lists]) raw[droppedKey(l as never)] = { at: hlc(1000), list: l };
    const dropped = parsePrefs(raw).weekStartsDropped;
    expect(dropped).toHaveLength(5);
    const after = computeXp(base({ weekStart: [['2000-01-01', 1]], weekStartsDropped: dropped }));
    expect(after.total).toBeGreaterThanOrEqual(before);
  });

  it('does not pay ticks made after the cancel: cancel first, then tick', () => {
    // Cancelled at once (stamp 50); the six ticks come later and were never judged under the pending rule.
    const out = computeXp(
      base({
        weekStart: [['2000-01-01', 1]],
        weekStartsDropped: [droppedAt(pending, 50)],
      }),
    );
    expect(out.weeks).toBe(0);
    expect(out.total).toBe(computeXp(base({ weekStart: [['2000-01-01', 1]] })).total);
  });

  it('pays ticks made before the cancel, and the one tick after it only as an ordinary tick', () => {
    const out = computeXp(
      base({
        ticks: [...sixDays, made(6, 2000)],
        weekStart: [['2000-01-01', 1]],
        weekStartsDropped: [droppedAt(pending)],
        today: day(6),
      }),
    );
    expect(out.weeks).toBe(1);
  });

  it('lowers it without the record of the cancelled change', () => {
    expect(computeXp(base({ weekStart: [['2000-01-01', 1]] })).weeks).toBe(0);
  });

  it('only changes weeks that start before the dropped change', () => {
    const next = [0, 1, 2, 3, 4, 5, 6].map((n) => made(n + 7, 200 + n));
    const out = computeXp(
      base({
        ticks: next,
        weekStart: [['2000-01-01', 1]],
        weekStartsDropped: [droppedAt(pending)],
        today: day(13),
      }),
    );
    expect(out.weeks).toBe(1);
  });
});

describe('computeXp across devices and at scale', () => {
  const st = (n: number) => `${n.toString(16).padStart(12, '0')}-0000-x`;
  const stamped = (n: number, stamp: number): TickDay => ({
    habit_id: 'h',
    local_date: day(n),
    created_hlc: st(stamp),
  });

  it('an earlier-stamped target raise from another device, pulled later, re-judges the week', () => {
    const s1 = sched('times_per_week', { created_hlc: st(1), times_per_week: 1 });
    const raise = sched('times_per_week', {
      id: 'r',
      created_hlc: st(5),
      effective_from: day(0),
      times_per_week: 3,
    });
    const run = (versions: ScheduleVersion[]) =>
      computeXp(input({ ticks: [stamped(0, 9)], schedulesOf: () => versions, today: day(0) }))
        .total;
    // The documented exception: this is the one way a total can go down besides a purge.
    expect(run([s1])).toBe(60);
    expect(run([s1, raise])).toBe(10);
  });

  it('an earlier-stamped unlink from another device, pulled later, takes the link bonus back', () => {
    const open = link('h', day(0));
    const run = (links: ReturnType<typeof link>[]) =>
      computeXp(
        input({
          ticks: [stamped(2, 9)],
          schedulesOf: () => [sched('times_per_week', { created_hlc: st(1), times_per_week: 5 })],
          links,
          today: day(2),
        }),
      ).total;
    expect(run([open])).toBe(15);
    expect(run([{ ...open, unlinked_on: day(1) }])).toBe(10);
  });

  it('many schedule versions over years of ticks stay fast', () => {
    const versions = Array.from({ length: 400 }, (_, i) =>
      sched('times_per_week', {
        id: `v${i}`,
        created_hlc: st(i + 1),
        effective_from: addDays('2024-01-01', i * 2),
        times_per_week: 1 + (i % 5),
      }),
    );
    const ticks: TickDay[] = Array.from({ length: 1000 }, (_, i) => ({
      habit_id: 'h',
      local_date: addDays('2024-01-01', i),
      created_hlc: st(500 + i),
    }));
    const t0 = performance.now();
    const r = computeXp(
      input({ ticks, schedulesOf: () => versions, today: addDays('2024-01-01', 1100) }),
    );
    expect(performance.now() - t0).toBeLessThan(50);
    expect(r.ticks).toBe(1000);
  });
});

describe('levels', () => {
  it('starts each level where the curve says', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8].map(levelStart)).toEqual([
      0, 100, 260, 480, 760, 1100, 1500, 1960,
    ]);
  });

  it('places XP in a level, the next one starting at its own threshold', () => {
    expect(levelAt(0)).toEqual({ level: 1, start: 0, next: 100 });
    expect(levelAt(99).level).toBe(1);
    expect(levelAt(100).level).toBe(2);
    expect(levelAt(1240)).toEqual({ level: 6, start: 1100, next: 1500 });
    expect(levelAt(1500).level).toBe(7);
  });

  it('gets harder: each level costs more than the one before', () => {
    for (let n = 1; n < 40; n++)
      expect(levelStart(n + 2) - levelStart(n + 1)).toBeGreaterThan(
        levelStart(n + 1) - levelStart(n),
      );
  });

  it('never drops a level as XP grows', () => {
    let last = 1;
    for (let xp = 0; xp < 20000; xp += 7) {
      const { level } = levelAt(xp);
      expect(level).toBeGreaterThanOrEqual(last);
      last = level;
    }
  });

  it('names levels', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 9, 10, 30].map(levelName)).toEqual([
      'Starter',
      'Starter',
      'Regular',
      'Regular',
      'Steady',
      'Steady',
      'Consistent',
      'Consistent',
      'Seasoned',
      'Seasoned',
    ]);
  });
});

describe('xpSpanDays', () => {
  it('counts both ends', () => {
    expect(xpSpanDays(MON, MON)).toBe(1);
    expect(xpSpanDays(MON, day(22))).toBe(23);
    expect(xpSpanDays(null, MON)).toBe(0);
  });
});

function mulberry(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('xpAtLevel', () => {
  const nine = Array.from({ length: 9 }, (_, i) => tick(`h${i}`, 0));
  it('replays only up to the event that reached the level and ends the span there', () => {
    const ticks = [...nine, tick('h9', 0), tick('h10', 4)];
    const r = xpAtLevel(
      input({ ticks, moodDates: [day(1), day(5)], reviews: [MON], today: day(20) }),
      levelStart(2),
    );
    expect(r.endDay).toBe(day(0));
    expect(r.totals).toMatchObject({ ticks: 10, moods: 0, reviews: 0, total: 100 });
  });
  it("ends the span on the review week's last day when a review crossed the level", () => {
    const r = xpAtLevel(
      input({ ticks: nine, moodDates: [day(1), day(8)], reviews: [MON], today: day(20) }),
      levelStart(2),
    );
    expect(r.endDay).toBe(day(6));
    expect(r.totals).toMatchObject({ ticks: 9, moods: 1, reviews: 1, total: 120 });
  });
  it('gives everything so far when the level was not reached', () => {
    const r = xpAtLevel(input({ ticks: nine }), levelStart(2));
    expect(r.endDay).toBeNull();
    expect(r.totals.total).toBe(90);
  });
});

describe('xpToday and rowXpNote', () => {
  it('counts only XP dated today and leaves nothing negative', () => {
    const base = {
      ticks: [
        { habit_id: 'h', local_date: '2026-12-09' },
        { habit_id: 'h', local_date: '2026-12-10' },
      ],
      schedulesOf: () => [],
      links: [],
      moodDates: ['2026-12-10'],
      weekStart: 1 as const,
      today: '2026-12-10',
    };
    expect(xpToday(base)).toBe(15);
    expect(xpToday({ ...base, ticks: [], moodDates: [] })).toBe(0);
  });
  it('words the row note', () => {
    expect(rowXpNote(15)).toBe('+15 XP');
    expect(rowXpNote(65)).toBe('+15 XP · target hit +50');
    expect(rowXpNote(50)).toBe('Target hit +50');
    expect(rowXpNote(0)).toBeNull();
  });
});
