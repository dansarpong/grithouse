import { HybridLogicalClock, uuid7, type RecordContext, type HlcState } from '../core';
import type { GritDb } from './schema';

const DEVICE_KEY = 'device_id';
const HLC_KEY = 'hlc_state';

/**
 * Loads (or creates) this device's id and clock. Creation runs in one read-write
 * transaction, which IndexedDB serialises across tabs, so two tabs opening together
 * can't each make a different device id.
 */
export async function loadRecordContext(
  db: GritDb,
  userId: string,
  wallClock: () => number = Date.now,
): Promise<RecordContext> {
  const { deviceId, saved } = await db.transaction('rw', db.meta, async () => {
    let id = (await db.meta.get(DEVICE_KEY))?.value as string | undefined;
    if (!id) {
      id = uuid7();
      await db.meta.put({ key: DEVICE_KEY, value: id });
    }
    return { deviceId: id, saved: (await db.meta.get(HLC_KEY))?.value as HlcState | undefined };
  });
  const clock = new HybridLogicalClock(deviceId, wallClock, saved);
  return { userId, deviceId, clock };
}

/**
 * Call inside a read-write transaction that includes `meta`, before stamping: takes
 * the persisted clock (another tab may have advanced it) into memory.
 */
export async function adoptStoredClock(db: GritDb, ctx: RecordContext): Promise<void> {
  const stored = (await db.meta.get(HLC_KEY))?.value as HlcState | undefined;
  if (stored) ctx.clock.adopt(stored);
}

/** Call inside the same transaction, after stamping. */
export async function saveClock(db: GritDb, ctx: RecordContext): Promise<void> {
  await db.meta.put({ key: HLC_KEY, value: ctx.clock.state });
}
