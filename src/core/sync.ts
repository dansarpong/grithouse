import { PURGE_AFTER_DAYS, type Envelope, type MutableEnvelope } from './envelope';
import { isHlc, parseHlc } from './hlc';
import type { TableName } from './types';

/** What a failed request told us, whatever the transport. */
export interface RemoteFailure {
  /** HTTP status, or null when no response came back (offline, DNS, timeout). */
  status: number | null;
  /** Postgres or PostgREST error code, e.g. `23514`, `PGRST301`. */
  code: string | null;
  message: string;
  details?: string | null;
}

/**
 * - `network`: nothing came back; retry later (offline is information, not an error).
 * - `transient`: the server is struggling or not ready; retry with backoff.
 * - `auth`: the access token is no longer accepted; refresh the session once, then retry.
 * - `hlc`: a stamp is past the server's 1 day bound; re-stamp and push again.
 * - `poison`: the server will never take this row (a check, type or policy refuses it).
 */
export type FailureKind = 'network' | 'transient' | 'auth' | 'hlc' | 'poison';

const HLC_CHECK = /hlc|invalid or future stamp/i;
const NOT_READY = new Set(['PGRST202', 'PGRST205', '42P01', '42883']);

export function classifyFailure(f: RemoteFailure): FailureKind {
  if (f.status === null || f.status === 0) return 'network';
  if (f.status === 401 || f.code === 'PGRST301' || f.code === 'PGRST303') return 'auth';
  if (f.status === 408 || f.status === 429 || f.status >= 500) return 'transient';
  if (f.status === 404 || (f.code !== null && NOT_READY.has(f.code))) return 'transient';
  if (f.code === '23514' && HLC_CHECK.test(`${f.message} ${f.details ?? ''}`)) return 'hlc';
  return 'poison';
}

/** Stamps further ahead than this are replaced when the server refuses an HLC (1 day is its bound). */
export const RESTAMP_AHEAD_MS = 60 * 60 * 1000;

function isStale(stamp: string, now: number, aheadMs: number): boolean {
  if (!isHlc(stamp)) return true;
  return parseHlc(stamp).physical > now + aheadMs;
}

/** True when a stamp on the record is malformed or ahead of the wall clock by more than `aheadMs`. */
export function hasStaleStamp(record: Envelope, now: number, aheadMs = RESTAMP_AHEAD_MS): boolean {
  if (isStale(record.created_hlc, now, aheadMs) || isStale(record.updated_hlc, now, aheadMs))
    return true;
  const fh = (record as Partial<MutableEnvelope>).field_hlc;
  return !!fh && Object.values(fh).some((s) => isStale(s, now, aheadMs));
}

/**
 * The record with every stale stamp replaced by `fresh()`, or null when none is stale. One
 * fresh stamp covers them all, and `updated_hlc` moves to it, so the push carries a stamp the
 * server can accept and the edit still orders after what it was based on. The server's refusal
 * is never answered by sending the same stamp again.
 */
export function restamp<T extends Envelope>(
  record: T,
  now: number,
  fresh: () => string,
  aheadMs = RESTAMP_AHEAD_MS,
): T | null {
  if (!hasStaleStamp(record, now, aheadMs)) return null;
  const hlc = fresh();
  const out: Envelope & Partial<MutableEnvelope> = { ...record };
  if (isStale(out.created_hlc, now, aheadMs)) out.created_hlc = hlc;
  out.updated_hlc = hlc;
  if (out.field_hlc) {
    const next: Record<string, string> = {};
    for (const [key, stamp] of Object.entries(out.field_hlc))
      next[key] = isStale(stamp, now, aheadMs) ? hlc : stamp;
    out.field_hlc = next;
  }
  return out as unknown as T;
}

export const BACKOFF_BASE_MS = 2_000;
export const BACKOFF_MAX_MS = 5 * 60 * 1000;

/** Wait before retry number `failures` (1 = first retry): 2 s doubling to 5 min, ±20% so devices don't sync in step. */
export function backoffMs(failures: number, random: () => number = Math.random): number {
  const base = Math.min(BACKOFF_MAX_MS, BACKOFF_BASE_MS * 2 ** Math.max(0, failures - 1));
  return Math.round(base * (0.8 + random() * 0.4));
}

export interface OutboxLike {
  seq?: number;
  table: TableName;
  record_id: string;
}

export interface PendingRecord<E extends OutboxLike> {
  table: TableName;
  record_id: string;
  /** Every outbox entry this push covers; they are removed once the row is accepted. */
  entries: E[];
}

/** Repeated edits of one record collapse into one push of its latest state. Keeps first-seen order. */
export function collapseOutbox<E extends OutboxLike>(entries: readonly E[]): PendingRecord<E>[] {
  const byRecord = new Map<string, PendingRecord<E>>();
  for (const entry of entries) {
    const key = `${entry.table}|${entry.record_id}`;
    const group = byRecord.get(key);
    if (group) group.entries.push(entry);
    else byRecord.set(key, { table: entry.table, record_id: entry.record_id, entries: [entry] });
  }
  return [...byRecord.values()];
}

export function chunk<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

const dayNumber = (d: Date) =>
  Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);

/**
 * Calendar days a tombstone has left before the purge, counted on the device's local dates, never
 * below 0: a habit deleted on the 3rd has 27 days left on the 6th, whatever the time of day.
 */
export function daysLeft(deletedAt: string, now: Date, purgeAfterDays = PURGE_AFTER_DAYS): number {
  const gone = dayNumber(now) - dayNumber(new Date(deletedAt));
  return Math.max(0, purgeAfterDays - Math.max(0, gone));
}

/** A refusal that can only be about a stamp's bound, not about the row's other contents. */
export function isDefiniteHlcFailure(f: RemoteFailure): boolean {
  return /(created|updated)_hlc_check|invalid or future stamp/i.test(
    `${f.message} ${f.details ?? ''}`,
  );
}
