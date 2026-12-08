import { describe, expect, it } from 'vitest';
import { stillHereGoals } from './still-here';
import { welcomeDue } from './welcome';

describe('welcomeDue', () => {
  it('needs a check-in at all', () => {
    expect(welcomeDue(null, '2026-12-08', null)).toBe(false);
  });
  it('waits for a gap of 7 days', () => {
    expect(welcomeDue('2026-12-02', '2026-12-08', null)).toBe(false);
    expect(welcomeDue('2026-12-01', '2026-12-08', null)).toBe(true);
  });
  it('shows once per gap and again after a new check-in and a new gap', () => {
    expect(welcomeDue('2026-11-20', '2026-12-08', '2026-11-20')).toBe(false);
    expect(welcomeDue('2026-12-01', '2026-12-08', '2026-11-20')).toBe(true);
  });
});

describe('stillHereGoals', () => {
  const g = (id: string, created: string) => ({ id, created_hlc: created });
  const goals = [g('a', '1'), g('b', '2'), g('c', '3'), g('d', '4'), g('e', '5')];
  it('lists the most recently ticked first, then newest, and counts the rest', () => {
    const last: Record<string, string | null> = {
      a: '2026-11-30',
      b: null,
      c: '2026-11-30',
      d: null,
      e: '2026-11-01',
    };
    const r = stillHereGoals(goals, (id) => last[id] ?? null);
    expect(r.shown.map((x) => x.id)).toEqual(['c', 'a', 'e']);
    expect(r.more).toBe(2);
  });
  it('is the same whatever the input order', () => {
    const last: Record<string, string | null> = { a: '2026-11-30', e: '2026-11-01' };
    const a = stillHereGoals(goals, (id) => last[id] ?? null).shown.map((x) => x.id);
    const b = stillHereGoals([...goals].reverse(), (id) => last[id] ?? null).shown.map((x) => x.id);
    expect(b).toEqual(a);
  });
  it('has nothing to add for one goal', () => {
    expect(stillHereGoals([g('a', '1')], () => null)).toEqual({ shown: [g('a', '1')], more: 0 });
  });
});
