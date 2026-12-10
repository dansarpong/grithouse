import { describe, expect, it } from 'vitest';
import { nextWeek, weekDates, weekEnd, weekLength, weekStartOf, weeksFrom } from './habits';
import { WEEK_STARTS_EPOCH, parsePrefs, weekRuleOf, type WeekStarts } from './prefs';
import { changeWeekStart, currentStartDay } from './week-change';

// 2026-12-09 is a Wednesday.
const TODAY = '2026-12-09';

describe('week rule with a dated list', () => {
  const rule: WeekStarts = [
    [WEEK_STARTS_EPOCH, 1],
    ['2026-12-13', 7],
  ];
  it('keeps Monday weeks before the change and runs Sunday weeks from it', () => {
    expect(weekStartOf('2026-12-09', rule)).toBe('2026-12-07');
    expect(weekEnd('2026-12-09', rule)).toBe('2026-12-12');
    expect(weekDates('2026-12-09', rule)).toHaveLength(6);
    expect(weekLength('2026-12-07', rule)).toBe(6);
    expect(weekStartOf('2026-12-13', rule)).toBe('2026-12-13');
    expect(weekEnd('2026-12-16', rule)).toBe('2026-12-19');
    expect(weekDates('2026-12-16', rule)).toHaveLength(7);
  });
  it('steps weeks across the change', () => {
    expect(nextWeek('2026-12-07', rule)).toBe('2026-12-13');
    expect(nextWeek('2026-12-13', rule)).toBe('2026-12-20');
    expect(weeksFrom('2026-12-20', -2, rule)).toBe('2026-12-07');
    expect(weeksFrom('2026-12-07', -1, rule)).toBe('2026-11-30');
    expect(weeksFrom('2026-12-07', 2, rule)).toBe('2026-12-20');
  });
  it('treats a plain number as one start for every date', () => {
    expect(weekStartOf('2026-12-09', 7)).toBe('2026-12-06');
    expect(weekDates('2026-12-09', 7)).toHaveLength(7);
  });
});

describe('changeWeekStart', () => {
  it('does nothing for the day weeks start on', () => {
    expect(changeWeekStart([], 1, TODAY, 1)).toBeNull();
  });
  it('starts the new day after today and shortens this week', () => {
    const c = changeWeekStart([], 1, TODAY, 7)!;
    expect(c.from).toBe('2026-12-13');
    expect(c.endsOn).toBe('2026-12-12');
    expect(c.short).toBe(true);
    expect(c.list).toEqual([
      [WEEK_STARTS_EPOCH, 1],
      ['2026-12-13', 7],
    ]);
  });
  it('replaces a pending change and keeps history', () => {
    const first = changeWeekStart([], 1, TODAY, 7)!;
    const again = changeWeekStart(first.list, 7, '2026-12-10', 3)!;
    expect(again.list).toEqual([
      [WEEK_STARTS_EPOCH, 1],
      ['2026-12-16', 3],
    ]);
    expect(currentStartDay(first.list, 7, TODAY)).toBe(1);
    expect(currentStartDay(first.list, 7, '2026-12-14')).toBe(7);
  });
  it('after it began, adds a further entry', () => {
    const c = changeWeekStart(
      [
        [WEEK_STARTS_EPOCH, 1],
        ['2026-12-13', 7],
      ],
      7,
      '2026-12-16',
      1,
    )!;
    expect(c.list).toHaveLength(3);
    expect(c.from).toBe('2026-12-21');
  });
});

describe('prefs week starts', () => {
  it('reads valid entries sorted and falls back to the column', () => {
    expect(weekRuleOf(5, {})).toBe(5);
    expect(
      weekRuleOf(5, {
        week_starts: [
          ['2026-12-13', 7],
          ['x', 3],
          ['2000-01-01', 1],
        ],
      }),
    ).toEqual([
      ['2000-01-01', 1],
      ['2026-12-13', 7],
    ]);
    expect(parsePrefs({ week_starts: 'no' }).weekStarts).toEqual([]);
  });
});

describe('a change that leaves a gap', () => {
  it('counts the days between this week’s end and the first new week', () => {
    const sundays: WeekStarts = [[WEEK_STARTS_EPOCH, 7]];
    const c = changeWeekStart(sundays, 7, TODAY, 1)!;
    expect(c.from).toBe('2026-12-14');
    expect(c.endsOn).toBe('2026-12-12');
    expect(c.short).toBe(false);
    expect(c.gap).toBe(1);
  });
  it('has no gap when the new start follows this week at once', () => {
    expect(changeWeekStart([], 1, TODAY, 7)!.gap).toBe(0);
  });
});
