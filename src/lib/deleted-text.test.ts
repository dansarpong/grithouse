import { describe, expect, it } from 'vitest';
import { daysLeftText } from './deleted-text';

const at = (iso: string) => new Date(iso);

describe('daysLeftText', () => {
  const deleted = '2026-12-01T00:00:00Z';
  it('counts days, then 1 day, then the last day', () => {
    expect(daysLeftText(deleted, at('2026-12-01T00:00:00Z'))).toBe('30 days left');
    expect(daysLeftText(deleted, at('2026-12-04T00:00:00Z'))).toBe('27 days left');
    // 48 hours left: still days. 47 hours left: one day.
    expect(daysLeftText(deleted, at('2026-12-29T00:00:00Z'))).toBe('2 days left');
    expect(daysLeftText(deleted, at('2026-12-29T01:00:00Z'))).toBe('1 day left');
    expect(daysLeftText(deleted, at('2026-12-30T00:00:00Z'))).toBe('1 day left');
    expect(daysLeftText(deleted, at('2026-12-30T01:00:00Z'))).toBe('Last day');
    expect(daysLeftText(deleted, at('2026-12-31T00:00:00Z'))).toBe('Last day');
  });
});
