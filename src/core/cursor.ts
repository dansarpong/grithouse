/**
 * The pull cursor. The server stamps every row with `server_updated_at = now()`, which is the
 * time its transaction began, so a row can become visible after a later-stamped row was
 * already read. Two things keep that from losing rows: the position is a (timestamp, id)
 * pair that pages without skipping rows stamped in the same instant, and every pull starts
 * `PULL_OVERLAP_MS` before the stored position, so a row that committed late is read on the
 * next pull. Merging a row twice changes nothing.
 */
export interface PullCursor {
  /** Canonical server time: `YYYY-MM-DDTHH:MM:SS.ffffffZ`, so strings compare in time order. */
  ts: string;
  id: string;
}

/** Longer than any request is allowed to hold a transaction open (the client times out at 30 s). */
export const PULL_OVERLAP_MS = 2 * 60 * 1000;

export const NIL_UUID = '00000000-0000-0000-0000-000000000000';

export const EPOCH_CURSOR: PullCursor = { ts: '1970-01-01T00:00:00.000000Z', id: NIL_UUID };

const TS_RE = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}:\d{2})(?:\.(\d{1,6}))?(Z|\+00(?::?00)?)$/;

/** Any ISO timestamp the server may return, as the canonical 6-digit UTC form. */
export function canonicalTs(value: string): string {
  const m = TS_RE.exec(value);
  if (m) return `${m[1]}T${m[2]}.${(m[3] ?? '').padEnd(6, '0')}Z`;
  const ms = Date.parse(value);
  if (Number.isNaN(ms)) throw new RangeError(`Not a timestamp: ${value}`);
  return `${new Date(ms).toISOString().slice(0, 23)}000Z`;
}

export function compareCursor(a: PullCursor, b: PullCursor): number {
  if (a.ts !== b.ts) return a.ts < b.ts ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function maxCursor(a: PullCursor, b: PullCursor): PullCursor {
  return compareCursor(a, b) >= 0 ? a : b;
}

/** Where a pull begins: the stored position minus the overlap, floored to the millisecond. */
export function pullStart(stored: PullCursor | null, overlapMs = PULL_OVERLAP_MS): PullCursor {
  if (!stored) return EPOCH_CURSOR;
  const ms = Date.parse(`${stored.ts.slice(0, 23)}Z`) - overlapMs;
  if (ms <= 0) return EPOCH_CURSOR;
  return { ts: `${new Date(ms).toISOString().slice(0, 23)}000Z`, id: NIL_UUID };
}

export function isCursor(value: unknown): value is PullCursor {
  const v = value as Partial<PullCursor> | null;
  return !!v && typeof v.ts === 'string' && typeof v.id === 'string' && TS_RE.test(v.ts);
}
