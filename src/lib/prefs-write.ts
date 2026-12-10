import { parsePrefs, PREF_KEYS } from '../core/prefs';
import { updateSettings } from '../db/game-settings';
import { writeCache } from './appearance';
import { failureKind, habits } from './habits.svelte';

export type SaveResult = { ok: true } | { ok: false; kind: 'full' | 'other' };

/** The columns of the settings row a preference change may carry besides `prefs` keys. */
export interface ColumnPatch {
  hub_name?: string | null;
  week_start?: 1 | 2 | 3 | 4 | 5 | 6 | 7;
}

/**
 * Save preference keys (a null value removes one) and optionally columns. The screen shows the new
 * value at once and goes back if the write fails; only the keys that were changed go back.
 */
export async function savePrefs(
  patch: Record<string, unknown>,
  columns: ColumnPatch = {},
): Promise<SaveResult> {
  const before = habits.rawPrefs;
  const hubBefore = habits.hubName;
  const weekBefore = habits.weekColumn;
  const next = { ...before, ...patch };
  habits.rawPrefs = next;
  habits.prefs = parsePrefs(next);
  if ('hub_name' in columns) habits.hubName = columns.hub_name ?? null;
  if (columns.week_start) habits.weekColumn = columns.week_start;
  writeCache(next, habits.hubName);
  let failed: 'full' | 'other' | null = null;
  let ran = false;
  const revert = () => {
    const keys = Object.keys(patch);
    if (!keys.every((k) => habits.rawPrefs[k] === next[k])) return;
    const back = { ...habits.rawPrefs };
    for (const k of keys) {
      if (k in before) back[k] = before[k];
      else delete back[k];
    }
    habits.rawPrefs = back;
    habits.prefs = parsePrefs(back);
    if ('hub_name' in columns && habits.hubName === (columns.hub_name ?? null))
      habits.hubName = hubBefore;
    if (columns.week_start && habits.weekColumn === columns.week_start)
      habits.weekColumn = weekBefore;
    writeCache(back, habits.hubName);
  };
  await habits.enqueue(async (db, ctx) => {
    ran = true;
    try {
      const stored = await updateSettings(db, ctx, { ...columns, prefs: patch });
      const stamped = Object.keys(patch).filter((k) => k.startsWith(PREF_KEYS.weekStartsDropped));
      if (stamped.length > 0) {
        const back = { ...habits.rawPrefs };
        for (const k of stamped) if (k in stored) back[k] = stored[k];
        habits.rawPrefs = back;
        habits.prefs = parsePrefs(back);
      }
    } catch (e) {
      failed = failureKind(e);
      revert();
    }
  });
  if (!ran) {
    failed = 'other';
    revert();
  }
  return failed ? { ok: false, kind: failed } : { ok: true };
}
