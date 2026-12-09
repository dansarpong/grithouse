import { describe, expect, it } from 'vitest';
import { daysLeftText, moreDaysText } from './deleted-text';

const at = (iso: string) => new Date(iso);

describe('daysLeftText', () => {
  const seen = '2026-12-01T12:00:00Z';
  it('counts days, then 1 day, then the last day, down to the purge', () => {
    expect(daysLeftText(seen, at('2026-12-01T12:00:00Z'))).toBe('30 days left');
    expect(daysLeftText(seen, at('2026-12-04T12:00:00Z'))).toBe('27 days left');
    expect(daysLeftText(seen, at('2026-12-29T12:00:00Z'))).toBe('2 days left');
    expect(daysLeftText(seen, at('2026-12-30T12:00:00Z'))).toBe('1 day left');
    expect(daysLeftText(seen, at('2026-12-31T12:00:00Z'))).toBe('Last day');
    expect(daysLeftText(seen, at('2027-01-05T12:00:00Z'))).toBe('Last day');
  });

  it('shows all 30 days while the server has not seen the delete', () => {
    expect(daysLeftText(null, at('2027-03-01T12:00:00Z'))).toBe('30 days left');
  });
});

describe('moreDaysText', () => {
  it('follows the 24-hour steps of the rows', () => {
    expect(moreDaysText(23)).toBe('for 23 more days');
    expect(moreDaysText(2)).toBe('for 2 more days');
    expect(moreDaysText(1)).toBe('for 1 more day');
    expect(moreDaysText(0)).toBe('for less than a day');
  });
});
