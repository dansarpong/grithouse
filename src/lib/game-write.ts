import type { MoodCheckin } from '../core';
import { setGameOn, setMood, updateSettings } from '../db/game-settings';
import type { GameSettings } from '../db/game';
import { failureKind, habits, type SetDoneResult } from './habits.svelte';
import { moodWord } from './mood';
import { ui } from './ui.svelte';

/**
 * Set today's mood (null clears it) and energy. The caller has already shown the tap; this goes
 * back to `before` if the write fails. A clear keeps the energy in the event, so setting a mood
 * again brings it back.
 */
export async function saveMood(
  mood: MoodCheckin['mood'],
  energy: MoodCheckin['energy'],
  before: typeof habits.mood,
): Promise<SetDoneResult> {
  const date = habits.today;
  let failed: SetDoneResult | null = null;
  await habits.enqueue(async (db, ctx) => {
    try {
      const saved = await setMood(db, ctx, date, mood, energy);
      habits.mood = saved;
      if (mood !== null)
        habits.xpData = { ...habits.xpData, moodDates: [...habits.xpData.moodDates, date] };
    } catch (e) {
      failed = { ok: false, kind: failureKind(e) };
      habits.mood = before;
    }
  });
  return failed ?? { ok: true };
}

/** Change a Game switch; it shows the new state at once and goes back if it didn't save. */
export async function setSwitch(
  key: keyof GameSettings,
  on: boolean,
): Promise<{ ok: true } | { ok: false; kind: 'full' | 'other' }> {
  const before = habits.settings;
  habits.settings = { ...before, [key]: on };
  let failed: 'full' | 'other' | null = null;
  await habits.enqueue(async (db, ctx) => {
    try {
      if (key === 'game') await setGameOn(db, ctx, on);
      else await updateSettings(db, ctx, { [key]: on });
    } catch (e) {
      failed = failureKind(e);
      habits.settings = before;
    }
  });
  return failed ? { ok: false, kind: failed } : { ok: true };
}

const SWITCH_KEY = 'switch';

/**
 * A Settings switch tapped (P1-GameOffStates): a failure goes back with the not-saved toast, which
 * stays until closed, the next tap or another successful save.
 */
export async function flipSwitch(key: keyof GameSettings, label: string): Promise<void> {
  const was = habits.settings[key];
  if (ui.toast?.error && ui.toast.key === SWITCH_KEY) ui.dismissToast();
  const r = await setSwitch(key, !was);
  if (r.ok) {
    if (ui.toast?.error && ui.toast.key === SWITCH_KEY) ui.dismissToast();
    return;
  }
  ui.showError(
    `${label} is still ${was ? 'on' : 'off'}`,
    r.kind === 'full'
      ? 'This device is out of storage. Free up some space, then try again.'
      : 'That change wasn’t saved on this device. Tap the switch to try again.',
    undefined,
    SWITCH_KEY,
  );
}

/** The error toast for a mood that didn't save (P1-MoodStates): a change, or a clear that didn't stick. */
export function moodFailure(
  kind: 'full' | 'other',
  clearing: number | null,
): { title: string; line: string } {
  return {
    title:
      clearing === null ? 'Your mood wasn’t saved' : `Your mood is still ${moodWord(clearing)}`,
    line:
      kind === 'full'
        ? 'This device is out of storage. Free up some space, then tap it again.'
        : 'That change wasn’t saved on this device. Tap it again to try again.',
  };
}

export function energyFailure(kind: 'full' | 'other'): string {
  return kind === 'full'
    ? 'Energy wasn’t saved: this device is out of storage. Free up some space, then pick it again.'
    : 'Energy wasn’t saved on this device. Pick it again to try again.';
}
