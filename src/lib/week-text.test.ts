import { describe, expect, it } from 'vitest';
import { endName, startName } from './week-text';

describe('week names follow the rule in force today', () => {
  const pending = [
    ['2000-01-01', 1],
    ['2026-12-13', 7],
  ] as const;
  it('ignores a change that has not begun', () => {
    expect(startName([...pending], '2026-12-09')).toBe('Monday');
    expect(endName([...pending], '2026-12-12')).toBe('Sunday');
  });
  it('follows it from its first day', () => {
    expect(startName([...pending], '2026-12-13')).toBe('Sunday');
    expect(endName([...pending], '2026-12-14')).toBe('Saturday');
  });
  it('reads a plain day', () => {
    expect(startName(3, '2026-12-09')).toBe('Wednesday');
  });
});
