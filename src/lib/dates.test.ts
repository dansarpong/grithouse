import { describe, expect, it } from 'vitest';
import { weekLabel, weekRange } from './dates';

describe('weekRange', () => {
  it('runs Monday to Sunday', () => {
    expect(weekRange(new Date(2026, 11, 6))).toBe('30 Nov – 6 Dec');
    expect(weekRange(new Date(2026, 11, 7))).toBe('7 Dec – 13 Dec');
    expect(weekRange(new Date(2026, 11, 2))).toBe('30 Nov – 6 Dec');
  });
});

describe('weekLabel', () => {
  it('names the months in full and adds a year only outside the current one', () => {
    expect(weekLabel('2026-11-23', '2026-11-29', '2026-12-06')).toBe('23 – 29 November');
    expect(weekLabel('2026-11-30', '2026-12-06', '2026-12-06')).toBe('30 November – 6 December');
    expect(weekLabel('2025-12-29', '2026-01-04', '2026-01-10')).toBe(
      '29 December 2025 – 4 January 2026',
    );
    expect(weekLabel('2025-11-24', '2025-11-30', '2026-01-10')).toBe('24 – 30 November 2025');
    expect(weekLabel('2025-11-24', '2025-12-02', '2026-01-10')).toBe(
      '24 November – 2 December 2025',
    );
  });
});

describe('msUntilMidnight', () => {
  it('counts to the next local midnight, a little past it', async () => {
    const { msUntilMidnight } = await import('./dates');
    expect(msUntilMidnight(new Date(2026, 11, 9, 23, 59, 30).getTime())).toBe(30_050);
    expect(msUntilMidnight(new Date(2026, 11, 9, 0, 0, 0).getTime())).toBe(86_400_050);
    expect(msUntilMidnight(new Date(2026, 11, 9, 23, 59, 59, 999).getTime())).toBe(1000);
  });
});
