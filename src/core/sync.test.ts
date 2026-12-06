import { describe, expect, it } from 'vitest';
import type { Envelope, MutableEnvelope } from './envelope';
import { formatHlc } from './hlc';
import {
  backoffMs,
  BACKOFF_MAX_MS,
  chunk,
  classifyFailure,
  collapseOutbox,
  daysLeft,
  hasStaleStamp,
  isDefiniteHlcFailure,
  restamp,
} from './sync';

const NOW = Date.parse('2026-12-06T10:00:00Z');
const stamp = (ms: number, counter = 0) => formatHlc({ physical: ms, counter, node: 'n' });

describe('classifyFailure', () => {
  const f = (
    status: number | null,
    code: string | null = null,
    message = '',
    details: string | null = null,
  ) => classifyFailure({ status, code, message, details });

  it.each([
    [null, null, 'network'],
    [0, null, 'network'],
    [401, 'PGRST301', 'auth'],
    [401, null, 'auth'],
    [408, null, 'transient'],
    [429, null, 'transient'],
    [500, null, 'transient'],
    [503, null, 'transient'],
    [404, 'PGRST205', 'transient'],
    [404, 'PGRST202', 'transient'],
    [403, '42501', 'poison'],
    [400, '22001', 'poison'],
    [400, '23502', 'poison'],
    [400, '23505', 'poison'],
    [400, '22P02', 'poison'],
    [413, null, 'poison'],
  ] as const)('%s %s is %s', (status, code, kind) => {
    expect(f(status, code)).toBe(kind);
  });

  it('tells a stamp bound from every other check', () => {
    expect(
      f(400, '23514', 'new row for relation "habit" violates check constraint "habit_name_check"'),
    ).toBe('poison');
    expect(
      f(
        400,
        '23514',
        'new row for relation "habit" violates check constraint "habit_updated_hlc_check"',
      ),
    ).toBe('hlc');
    expect(f(400, '23514', 'field_hlc holds an invalid or future stamp')).toBe('hlc');
    expect(f(400, '23514', 'violates check constraint "habit_field_hlc_check"')).toBe('hlc');
  });

  it('knows which refusals can only be about a stamp', () => {
    expect(
      isDefiniteHlcFailure({
        status: 400,
        code: '23514',
        message: 'violates check constraint "habit_created_hlc_check"',
      }),
    ).toBe(true);
    expect(
      isDefiniteHlcFailure({
        status: 400,
        code: '23514',
        message: 'field_hlc holds an invalid or future stamp',
      }),
    ).toBe(true);
    expect(
      isDefiniteHlcFailure({
        status: 400,
        code: '23514',
        message: 'violates check constraint "habit_field_hlc_check"',
      }),
    ).toBe(false);
  });
});

describe('restamp', () => {
  const record = (updated: string, fields: Record<string, string>): MutableEnvelope => ({
    id: 'r',
    user_id: 'u',
    created_hlc: stamp(NOW - 1000),
    updated_hlc: updated,
    device_id: 'd',
    deleted_at: null,
    field_hlc: fields,
  });

  it('sees stamps past the bound and malformed ones, and nothing else', () => {
    expect(hasStaleStamp(record(stamp(NOW), { name: stamp(NOW) }), NOW)).toBe(false);
    expect(hasStaleStamp(record(stamp(NOW), { name: stamp(NOW + 2 * 3_600_000) }), NOW)).toBe(true);
    expect(hasStaleStamp(record(stamp(NOW), { name: 'garbage' }), NOW)).toBe(true);
  });

  it('replaces only the stale stamps with a fresh one and moves updated_hlc to it', () => {
    const future = stamp(NOW + 3 * 86_400_000);
    const ok = stamp(NOW - 5000);
    const r = record(future, { name: future, color: ok });
    const out = restamp(r, NOW, () => stamp(NOW + 1))!;
    expect(out.field_hlc).toEqual({ name: stamp(NOW + 1), color: ok });
    expect(out.updated_hlc).toBe(stamp(NOW + 1));
    expect(out.created_hlc).toBe(r.created_hlc);
  });

  it('returns null when nothing is stale', () => {
    expect(restamp(record(stamp(NOW), { name: stamp(NOW) }), NOW, () => stamp(NOW + 1))).toBeNull();
  });

  it('restamps an append-only row’s own stamps', () => {
    const future = stamp(NOW + 5 * 86_400_000);
    const e: Envelope = {
      id: 'e',
      user_id: 'u',
      created_hlc: future,
      updated_hlc: future,
      device_id: 'd',
      deleted_at: null,
    };
    const out = restamp(e, NOW, () => stamp(NOW + 7))!;
    expect(out.created_hlc).toBe(stamp(NOW + 7));
    expect(out.updated_hlc).toBe(stamp(NOW + 7));
  });
});

describe('backoffMs', () => {
  const mid = () => 0.5;
  it('starts at 2 s and doubles', () => {
    expect([1, 2, 3, 4].map((n) => backoffMs(n, mid))).toEqual([2000, 4000, 8000, 16000]);
  });
  it('is capped at 5 minutes', () => {
    expect(backoffMs(30, mid)).toBe(BACKOFF_MAX_MS);
  });
  it('jitters by 20% either way', () => {
    expect(backoffMs(3, () => 0)).toBe(6400);
    expect(backoffMs(3, () => 1)).toBe(9600);
  });
});

describe('collapseOutbox', () => {
  it('collapses repeated edits of one record and keeps the order of first sight', () => {
    const groups = collapseOutbox([
      { seq: 1, table: 'habit' as const, record_id: 'a' },
      { seq: 2, table: 'checkin' as const, record_id: 'c' },
      { seq: 3, table: 'habit' as const, record_id: 'a' },
      { seq: 4, table: 'habit' as const, record_id: 'b' },
    ]);
    expect(groups.map((g) => [g.table, g.record_id, g.entries.map((e) => e.seq)])).toEqual([
      ['habit', 'a', [1, 3]],
      ['checkin', 'c', [2]],
      ['habit', 'b', [4]],
    ]);
  });
});

describe('chunk', () => {
  it('splits into groups of at most n', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunk([], 3)).toEqual([]);
  });
});

describe('daysLeft', () => {
  const seen = '2026-12-03T22:00:00Z';
  it('counts down to the purge in 24-hour steps', () => {
    expect(daysLeft(seen, new Date('2026-12-03T22:00:00Z'))).toBe(30);
    expect(daysLeft(seen, new Date('2026-12-03T22:30:00Z'))).toBe(29);
    expect(daysLeft(seen, new Date('2026-12-06T12:00:00Z'))).toBe(27);
    // 48 hours left: 2 days; 47 hours: 1 day; 23 hours: the last day.
    expect(daysLeft(seen, new Date('2026-12-31T22:00:00Z'))).toBe(2);
    expect(daysLeft(seen, new Date('2026-12-31T23:00:00Z'))).toBe(1);
    expect(daysLeft(seen, new Date('2027-01-01T22:00:00Z'))).toBe(1);
    expect(daysLeft(seen, new Date('2027-01-01T23:00:00Z'))).toBe(0);
  });
  it('holds at 0 after the purge time, until the row leaves, and never goes above 30', () => {
    expect(daysLeft(seen, new Date('2027-03-01T12:00:00Z'))).toBe(0);
    expect(daysLeft(seen, new Date('2026-12-01T12:00:00Z'))).toBe(30);
  });
});
