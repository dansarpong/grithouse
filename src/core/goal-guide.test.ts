import { describe, expect, it } from 'vitest';
import { guideFacts, weeksTouched, type GuideInput } from './goal-guide';
import { fullWeekTarget } from './goals';

const base: GuideInput = {
  type: 'consistency',
  target: 10,
  starts: '2027-01-04',
  ends: '2027-03-28',
  today: '2026-12-08',
  weekStart: 1,
  editing: false,
  count: 0,
};

describe('weeksTouched', () => {
  it('counts every Monday to Sunday week the dates touch', () => {
    expect(weeksTouched('2027-01-04', '2027-03-28')).toBe(12);
    expect(weeksTouched('2027-01-06', '2027-03-28')).toBe(12);
    expect(weeksTouched('2027-01-06', '2027-01-06')).toBe(1);
    expect(weeksTouched('2027-01-03', '2027-01-04')).toBe(2);
    expect(weeksTouched('2027-01-05', '2027-01-04')).toBe(0);
  });

  it('follows the week start setting', () => {
    expect(weeksTouched('2027-01-03', '2027-01-04', 7)).toBe(1);
    expect(weeksTouched('2027-01-02', '2027-01-04', 7)).toBe(2);
  });
});

describe('guideFacts', () => {
  it('reads spare weeks off the weeks the dates touch', () => {
    expect(guideFacts(base)).toMatchObject({ weeks: 12, spare: 2, firstCut: null, lastCut: null });
    expect(guideFacts({ ...base, target: 12 }).spare).toBe(0);
    expect(guideFacts({ ...base, target: 14 }).spare).toBe(-2);
  });

  it('counts a week cut short at either end, as goalMoves does', () => {
    const f = guideFacts({ ...base, starts: '2027-01-06', ends: '2027-03-25' });
    expect(f).toMatchObject({ weeks: 12, firstCut: '2027-01-06', lastCut: '2027-03-25' });
  });

  it('has no weeks without both dates, or with the end before the start', () => {
    expect(guideFacts({ ...base, ends: null }).weeks).toBeNull();
    expect(guideFacts({ ...base, starts: null }).spare).toBeNull();
    expect(guideFacts({ ...base, ends: '2027-01-01' })).toMatchObject({ weeks: null, spare: null });
  });

  it('leaves spare weeks out while the target is not valid', () => {
    expect(guideFacts({ ...base, target: null }).spare).toBeNull();
  });

  it('works out a Total pace with goals.ts: to go over the weeks left', () => {
    const total = { ...base, type: 'total' as const, target: 48, starts: null, ends: '2027-02-28' };
    expect(guideFacts(total).pace).toBe(4);
    expect(guideFacts({ ...total, editing: true, count: 10 }).pace).toBe(3.2);
    expect(guideFacts({ ...total, ends: null }).pace).toBeNull();
    expect(guideFacts({ ...total, ends: '2026-12-01' }).pace).toBeNull();
    expect(guideFacts({ ...total, type: 'consistency' }).pace).toBeNull();
  });
});

describe('fullWeekTarget', () => {
  it('is N for times a week, each set day, and 7 for daily', () => {
    expect(fullWeekTarget({ rule: 'times_per_week', times_per_week: 4, days: null })).toBe(4);
    expect(fullWeekTarget({ rule: 'times_per_week', times_per_week: null, days: null })).toBe(1);
    expect(fullWeekTarget({ rule: 'set_days', times_per_week: null, days: [1, 3, 5] })).toBe(3);
    expect(fullWeekTarget({ rule: 'daily', times_per_week: null, days: null })).toBe(7);
  });
});
