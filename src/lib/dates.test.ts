import { describe, expect, it } from 'vitest';
import { weekRange } from './dates';

describe('weekRange', () => {
  it('runs Monday to Sunday', () => {
    expect(weekRange(new Date(2026, 11, 6))).toBe('30 Nov – 6 Dec');
    expect(weekRange(new Date(2026, 11, 7))).toBe('7 Dec – 13 Dec');
    expect(weekRange(new Date(2026, 11, 2))).toBe('30 Nov – 6 Dec');
  });
});
