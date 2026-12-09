import type { Area, LocalDate, RecordContext } from '../core';
import { MAX_FREEZES } from '../core/freezes';
import {
  createArea,
  deleteArea,
  loadAreaData,
  moveArea,
  restoreArea,
  updateArea,
  type AreaInput,
} from '../db/areas';
import {
  earnFreeze as earnWrite,
  hideFreezeDay,
  loadFreezeDevice,
  loadFreezeEvents,
  markReversedSeen,
  spendFreeze,
  undoFreeze,
} from '../db/freezes';
import type { GritDb } from '../db';
import { weekdayName } from './dates';
import { freezeCount } from './freeze-text';
import { failureKind, habits, type SetDoneResult } from './habits.svelte';
import { ui } from './ui.svelte';

async function reloadAreas(db: GritDb) {
  const data = await loadAreaData(db);
  if (habits.database === db) {
    habits.areas = data.areas;
    habits.deletedAreas = data.deleted;
  }
}

async function reloadFreezes(db: GritDb) {
  const [events, device] = await Promise.all([loadFreezeEvents(db), loadFreezeDevice(db)]);
  if (habits.database === db) {
    habits.freezeEvents = events;
    habits.freezeDevice = device;
  }
}

async function writeAreas<T>(job: (db: GritDb, ctx: RecordContext) => Promise<T>): Promise<T> {
  const out = await habits.enqueue(async (db, ctx) => {
    const result = await job(db, ctx);
    await reloadAreas(db);
    return result;
  }, true);
  return out as T;
}

export const addArea = (input: AreaInput): Promise<Area> =>
  writeAreas((db, ctx) => createArea(db, ctx, input));
export const saveArea = (id: string, input: AreaInput): Promise<Area | null> =>
  writeAreas((db, ctx) => updateArea(db, ctx, id, input));
export const removeArea = (id: string): Promise<Area | null> =>
  writeAreas((db, ctx) => deleteArea(db, ctx, id));
export const bringBackArea = (id: string): Promise<Area | null> =>
  writeAreas((db, ctx) => restoreArea(db, ctx, id));

/** Move an area one place; false when the write failed (the caller says so) or it can't move. */
export async function shiftArea(id: string, by: -1 | 1): Promise<boolean | null> {
  try {
    return await writeAreas((db, ctx) => moveArea(db, ctx, id, by));
  } catch {
    return null;
  }
}

/** A freeze for a perfect week: recorded once, announced once on this device. */
export async function earnFreeze(week: LocalDate): Promise<void> {
  const res = await habits.enqueue(async (db, ctx) => {
    const r = await earnWrite(db, ctx, week, habits.today);
    await reloadFreezes(db);
    return r;
  });
  if (!res || res.kind === 'known' || !habits.settings.game) return;
  if (res.kind === 'earned')
    ui.showToast('You earned a freeze', `Last week was perfect. You have ${res.balance}.`);
  else ui.showToast('Last week was perfect', `Your freezes are full: you have ${MAX_FREEZES}.`);
}

/** Cover `day`: a toast with Undo, or the not-saved toast. */
export async function useFreeze(day: LocalDate): Promise<SetDoneResult> {
  const name = weekdayName(day);
  try {
    const res = await habits.enqueue(async (db, ctx) => {
      const r = await spendFreeze(db, ctx, day, habits.today);
      await reloadFreezes(db);
      return r;
    }, true);
    if (!res || !res.ok) {
      showNotCovered(name, 'other');
      return { ok: false, kind: 'other' };
    }
    ui.showToast(`${name} is covered`, `${freezeCount(res.left)} left`, () => {
      void undoSpend(day);
    });
    return { ok: true };
  } catch (e) {
    const kind = failureKind(e);
    showNotCovered(name, kind);
    return { ok: false, kind };
  }
}

function showNotCovered(name: string, kind: 'full' | 'other') {
  ui.showError(
    `${name} wasn’t covered`,
    kind === 'full'
      ? 'This device is out of storage. Free up some space, then try again.'
      : 'That change wasn’t saved on this device. Try again.',
  );
}

async function undoSpend(day: LocalDate): Promise<void> {
  try {
    await habits.enqueue(async (db, ctx) => {
      await undoFreeze(db, ctx, day, habits.today);
      await reloadFreezes(db);
    }, true);
  } catch {
    ui.showError(
      `${weekdayName(day)} is still covered`,
      'That change wasn’t saved on this device. Try again.',
    );
  }
}

/** × on the prompt: not offered again on this device. */
export async function hidePrompt(day: LocalDate): Promise<void> {
  await habits.enqueue(async (db) => {
    await hideFreezeDay(db, day, habits.today);
    await reloadFreezes(db);
  });
}

/** OK on the banner for spends an offline merge gave back. */
export async function acknowledgeReversed(ids: readonly string[]): Promise<void> {
  await habits.enqueue(async (db) => {
    await markReversedSeen(db, ids);
    await reloadFreezes(db);
  });
}
