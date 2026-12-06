import { describe, expect, it } from 'vitest';
import {
  canonicalTs,
  compareCursor,
  EPOCH_CURSOR,
  isCursor,
  maxCursor,
  NIL_UUID,
  PULL_OVERLAP_MS,
  pullStart,
} from './cursor';

describe('canonicalTs', () => {
  it.each([
    ['2026-12-06T10:00:00Z', '2026-12-06T10:00:00.000000Z'],
    ['2026-12-06T10:00:00+00:00', '2026-12-06T10:00:00.000000Z'],
    ['2026-12-06T10:00:00.5+00:00', '2026-12-06T10:00:00.500000Z'],
    ['2026-12-06T10:00:00.123456+00:00', '2026-12-06T10:00:00.123456Z'],
    ['2026-12-06 10:00:00.12+00', '2026-12-06T10:00:00.120000Z'],
    ['2026-12-06T12:00:00.250+02:00', '2026-12-06T10:00:00.250000Z'],
  ])('%s -> %s', (input, out) => {
    expect(canonicalTs(input)).toBe(out);
  });

  it('puts trailing-zero-trimmed server output in time order as plain strings', () => {
    const times = [
      '2026-12-06T10:00:00+00:00',
      '2026-12-06T10:00:00.5+00:00',
      '2026-12-06T10:00:00.51+00:00',
      '2026-12-06T10:00:01+00:00',
    ].map(canonicalTs);
    expect([...times].sort()).toEqual(times);
  });

  it('rejects text that is not a time', () => {
    expect(() => canonicalTs('yesterday')).toThrow();
  });
});

describe('cursor order', () => {
  it('orders by time, then id', () => {
    const a = { ts: '2026-12-06T10:00:00.000001Z', id: 'a' };
    const b = { ts: '2026-12-06T10:00:00.000001Z', id: 'b' };
    const c = { ts: '2026-12-06T10:00:00.000002Z', id: '0' };
    expect(compareCursor(a, b)).toBe(-1);
    expect(compareCursor(b, c)).toBe(-1);
    expect(compareCursor(c, c)).toBe(0);
    expect(maxCursor(a, c)).toBe(c);
  });
});

describe('pullStart', () => {
  it('begins at the epoch with no stored position', () => {
    expect(pullStart(null)).toEqual(EPOCH_CURSOR);
  });

  it('begins the overlap before the stored position, floored to the millisecond', () => {
    const start = pullStart({ ts: '2026-12-06T10:05:00.123456Z', id: 'x' });
    expect(start).toEqual({ ts: '2026-12-06T10:03:00.123000Z', id: NIL_UUID });
    expect(
      Date.parse(start.ts) <= Date.parse('2026-12-06T10:05:00.123456Z') - PULL_OVERLAP_MS,
    ).toBe(true);
  });

  it('never goes before the epoch', () => {
    expect(pullStart({ ts: '1970-01-01T00:00:10.000000Z', id: 'x' })).toEqual(EPOCH_CURSOR);
  });
});

describe('isCursor', () => {
  it('accepts only the stored shape', () => {
    expect(isCursor({ ts: '2026-12-06T10:00:00.000000Z', id: 'x' })).toBe(true);
    expect(isCursor({ ts: 'soon', id: 'x' })).toBe(false);
    expect(isCursor(null)).toBe(false);
  });
});
