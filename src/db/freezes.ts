import {
  addDays,
  createAppendOnly,
  type FreezeEvent,
  type FreezeKind,
  type LocalDate,
  type RecordContext,
} from '../core';
import { MAX_FREEZES, freezeState, type FreezeRow } from '../core/freezes';
import type { GritDb } from './schema';
import { appendRecord } from './write';

const HIDDEN_KEY = 'freeze_hidden';
const JUDGED_KEY = 'freeze_judged';
const REVERSED_SEEN_KEY = 'freeze_reversed_seen';

/** Every live freeze event: the balance and the covered days are derived from them. */
export async function loadFreezeEvents(db: GritDb): Promise<FreezeRow[]> {
  return db.freeze_event.filter((e) => !e.deleted_at).toArray();
}

export interface FreezeDevice {
  /** Days the user hid the prompt for with ×. */
  hidden: LocalDate[];
  /** The week whose perfect result this device has already announced. */
  judged: LocalDate | null;
  /** Reversed spends the user has seen the banner for. */
  reversedSeen: string[];
}

export async function loadFreezeDevice(db: GritDb): Promise<FreezeDevice> {
  const [hidden, judged, seen] = await Promise.all([
    db.meta.get(HIDDEN_KEY),
    db.meta.get(JUDGED_KEY),
    db.meta.get(REVERSED_SEEN_KEY),
  ]);
  const list = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  return {
    hidden: list(hidden?.value),
    judged: typeof judged?.value === 'string' ? judged.value : null,
    reversedSeen: list(seen?.value),
  };
}

/** × on the prompt: this day is not offered again on this device (days out of reach are forgotten). */
export async function hideFreezeDay(db: GritDb, day: LocalDate, today: LocalDate): Promise<void> {
  await db.transaction('rw', db.meta, async () => {
    const cur = ((await db.meta.get(HIDDEN_KEY))?.value as string[] | undefined) ?? [];
    const keep = cur.filter((d) => d >= addDays(today, -7));
    if (!keep.includes(day)) keep.push(day);
    await db.meta.put({ key: HIDDEN_KEY, value: keep });
  });
}

/** OK on the reversed-spends banner. */
export async function markReversedSeen(db: GritDb, ids: readonly string[]): Promise<void> {
  await db.transaction('rw', db.meta, async () => {
    const cur = ((await db.meta.get(REVERSED_SEEN_KEY))?.value as string[] | undefined) ?? [];
    await db.meta.put({ key: REVERSED_SEEN_KEY, value: [...new Set([...cur, ...ids])] });
  });
}

const TABLES = (db: GritDb) => [db.freeze_event, db.outbox, db.meta];

function event(
  ctx: RecordContext,
  kind: FreezeKind,
  today: LocalDate,
  covers: LocalDate,
): FreezeEvent {
  return createAppendOnly<FreezeEvent>(ctx, { kind, local_date: today, covers_date: covers });
}

export type SpendResult = { ok: true; left: number } | { ok: false; kind: 'unavailable' };

/** Cover `day`: one event, written only when a freeze is left and the day isn't covered already. */
export async function spendFreeze(
  db: GritDb,
  ctx: RecordContext,
  day: LocalDate,
  today: LocalDate,
): Promise<SpendResult> {
  return db.transaction('rw', TABLES(db), async () => {
    const state = freezeState(await loadFreezeEvents(db));
    if (state.balance <= 0 || state.covered.has(day)) return { ok: false, kind: 'unavailable' };
    await appendRecord(db, ctx, 'freeze_event', () => event(ctx, 'spent', today, day));
    return { ok: true, left: state.balance - 1 };
  });
}

/** Undo a spend: a new event that uncovers the day and gives the freeze back. */
export async function undoFreeze(
  db: GritDb,
  ctx: RecordContext,
  day: LocalDate,
  today: LocalDate,
): Promise<boolean> {
  return db.transaction('rw', TABLES(db), async () => {
    const state = freezeState(await loadFreezeEvents(db));
    if (!state.covered.has(day)) return false;
    await appendRecord(db, ctx, 'freeze_event', () => event(ctx, 'unspent', today, day));
    return true;
  });
}

export type EarnResult = { kind: 'earned'; balance: number } | { kind: 'full' } | { kind: 'known' };

/**
 * Record the freeze a perfect `week` earns, once however many devices judge it. `known`: another
 * device did, or this one announced it already; `full`: three are held, so nothing is written.
 */
export async function earnFreeze(
  db: GritDb,
  ctx: RecordContext,
  week: LocalDate,
  today: LocalDate,
): Promise<EarnResult> {
  return db.transaction('rw', TABLES(db), async () => {
    if ((await db.meta.get(JUDGED_KEY))?.value === week) return { kind: 'known' };
    const state = freezeState(await loadFreezeEvents(db));
    await db.meta.put({ key: JUDGED_KEY, value: week });
    if (state.earned.has(week)) return { kind: 'known' };
    if (state.balance >= MAX_FREEZES) return { kind: 'full' };
    await appendRecord(db, ctx, 'freeze_event', () => event(ctx, 'earned', today, week));
    return { kind: 'earned', balance: state.balance + 1 };
  });
}
