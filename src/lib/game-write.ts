import { levelAt, type MoodCheckin } from '../core';
import { markLevelSeen } from '../db/game';
import { readLevelSeen, setGameOn, setMood, updateSettings } from '../db/game-settings';
import type { GameSettings } from '../db/game';
import { failureKind, habits, type SetDoneResult } from './habits.svelte';
import { buzz } from './game';
import { moodWord } from './mood';
import { ui } from './ui.svelte';

const same = (a: typeof habits.mood, b: typeof habits.mood) =>
  a?.mood === b?.mood && a?.energy === b?.energy;

/** The level-up buzz: 30 ms, a 60 ms pause, 30 ms. */
const LEVEL_BUZZ = [30, 60, 30];

/**
 * After a tap earned `gain` XP on top of `before`: opens the level-up screen if that tap itself
 * crossed a level this device hasn't shown yet (one screen for the highest), unless the game is
 * off. With `wait` (a mood pick) it opens once the Mood saved sheet closes. Returns whether it
 * opened or is waiting. The high-water mark is read and raised inside the write chain, so two
 * taps, or two tabs, never show the same level twice.
 */
export async function levelUpFor(
  before: number,
  gain: number,
  opener: HTMLElement | null,
  wait = false,
): Promise<boolean> {
  const from = levelAt(before).level;
  const level = levelAt(before + gain).level;
  if (!habits.settings.game || gain <= 0 || level <= from) return false;
  let show = false;
  await habits.enqueue(async (db) => {
    const seen = (await readLevelSeen(db)) ?? from;
    show = level > seen;
    await markLevelSeen(db, level);
  });
  if (!show) return false;
  ui.levelUpOpener = opener;
  buzz(LEVEL_BUZZ);
  if (wait) ui.levelUpWait = level;
  else ui.levelUp = level;
  return true;
}

/**
 * A tap on the mood scale. The caller has already shown it (`optimistic`) and passes the state it
 * replaced and the day it was made for; this saves it, says what happened, and goes back if it failed.
 */
export async function pickMood(
  value: 1 | 2 | 3 | 4 | 5,
  opener: HTMLElement,
  stored: typeof habits.mood,
  optimistic: NonNullable<typeof habits.mood>,
  date: string,
): Promise<string> {
  const prior = stored?.mood ?? null;
  const before = habits.xp.total;
  const gain = prior === null && optimistic.mood !== null ? habits.gainOfMood(date) : 0;
  const res = await saveMood(optimistic.mood, optimistic.energy, stored, optimistic, date);
  if (!res.ok) {
    const { title, line } = moodFailure(res.kind, optimistic.mood === null ? value : null);
    ui.showError(title, line, undefined, 'mood');
    return '';
  }
  if (ui.toast?.error && ui.toast.key === 'mood') ui.dismissToast();
  if (optimistic.mood === null) return 'Mood cleared';
  const sheet = prior === null && stored?.energy == null;
  if (sheet) {
    ui.energyFrom = 'pick';
    ui.toggle('energy', opener);
  }
  await levelUpFor(before, gain, opener, sheet);
  return sheet ? '' : prior !== null ? `Mood changed to ${moodWord(value)}` : 'Mood saved';
}

/**
 * Save today's mood and energy (`mood: null` clears it). `optimistic` is what the caller showed;
 * on failure it is put back as `before`, unless a later tap has replaced it. A clear keeps the
 * energy in the event, so setting a mood again brings it back.
 */
export async function saveMood(
  mood: MoodCheckin['mood'],
  energy: MoodCheckin['energy'],
  before: typeof habits.mood,
  optimistic: typeof habits.mood,
  date: string,
): Promise<SetDoneResult> {
  let failed: SetDoneResult | null = null;
  await habits.enqueue(async (db, ctx) => {
    try {
      const saved = await setMood(db, ctx, date, mood, energy);
      if (habits.today === date && same(habits.mood, optimistic)) habits.mood = saved;
      if (mood !== null)
        habits.xpData = { ...habits.xpData, moodDates: [...habits.xpData.moodDates, date] };
    } catch (e) {
      failed = { ok: false, kind: failureKind(e) };
      if (habits.today === date && same(habits.mood, optimistic)) habits.mood = before;
    }
  });
  return failed ?? { ok: true };
}

/** Change a Game switch; it shows the new state at once and goes back if it didn't save. */
export async function setSwitch(
  key: keyof GameSettings,
  on: boolean,
): Promise<{ ok: true } | { ok: false; kind: 'full' | 'other' }> {
  const was = habits.settings[key];
  habits.settings = { ...habits.settings, [key]: on };
  let failed: 'full' | 'other' | null = null;
  await habits.enqueue(async (db, ctx) => {
    try {
      if (key === 'game') await setGameOn(db, ctx, on);
      else await updateSettings(db, ctx, { [key]: on });
    } catch (e) {
      failed = failureKind(e);
      // Only this switch goes back: another one may have been tapped since.
      if (habits.settings[key] === on) habits.settings = { ...habits.settings, [key]: was };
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
