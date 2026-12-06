import { HybridLogicalClock, uuid7, type RecordContext, type HlcState } from '../core';
import type { GritDb } from './schema';

const DEVICE_KEY = 'device_id';
const HLC_KEY = 'hlc_state';

/** Loads (or creates) this device's id and clock, persisting clock state on every tick. */
export async function loadRecordContext(db: GritDb, userId: string): Promise<RecordContext> {
  let deviceId = (await db.meta.get(DEVICE_KEY))?.value as string | undefined;
  if (!deviceId) {
    deviceId = uuid7();
    await db.meta.put({ key: DEVICE_KEY, value: deviceId });
  }
  const saved = (await db.meta.get(HLC_KEY))?.value as HlcState | undefined;
  const clock = new HybridLogicalClock(deviceId, Date.now, saved);
  return { userId, deviceId, clock };
}

export async function saveClock(db: GritDb, ctx: RecordContext): Promise<void> {
  await db.meta.put({ key: HLC_KEY, value: ctx.clock.state });
}
