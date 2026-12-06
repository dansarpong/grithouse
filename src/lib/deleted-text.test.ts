import { describe, expect, it } from 'vitest';
import { daysLeftText } from './deleted-text';

const at = (iso: string) => new Date(iso);

describe('daysLeftText', () => {
  const deleted = '2026-12-01T12:00:00Z';
  it('counts days, then 1 day, then the last day', () => {
    expect(daysLeftText(deleted, at('2026-12-01T12:00:00Z'))).toBe('30 days left');
    expect(daysLeftText(deleted, at('2026-12-04T12:00:00Z'))).toBe('27 days left');
    expect(daysLeftText(deleted, at('2026-12-29T12:00:00Z'))).toBe('2 days left');
    expect(daysLeftText(deleted, at('2026-12-30T12:00:00Z'))).toBe('1 day left');
    expect(daysLeftText(deleted, at('2026-12-31T12:00:00Z'))).toBe('Last day');
    expect(daysLeftText(deleted, at('2027-01-05T12:00:00Z'))).toBe('Last day');
  });

  it('shows all 30 days while the server has not seen the delete', () => {
    expect(daysLeftText(null, at('2027-03-01T12:00:00Z'))).toBe('30 days left');
  });
});
