import { levelAt, type GameIntensity, type MoodCheckin } from '../core';
import { markLevelSeen, setLevelPending } from '../db/game';
import { readLevelSeen, setGameIntensity, setMood, updateSettings } from '../db/game-settings';
import type { GameSettings } from '../db/game';
import { failureKind, habits, type SetDoneResult } from './habits.svelte';
import { moodWordsOf } from '../core/prefs';
import { moodWord } from './mood';
import { ui } from './ui.svelte';

type SwitchKey = 'celebrations' | 'haptics';

const same = (a: typeof habits.mood, b: typeof habits.mood) =>
  a?.mood === b?.mood && a?.energy === b?.energy;

/**
 * After a tap earned `gain` XP on top of `before`: asks for the level-up screen if that tap itself
 * crossed a level this device hasn't shown yet (one screen for the highest), unless the game is
 * off. With `wait` (a mood pick) it opens once the Mood saved sheet closes. Returns whether it
 * asked. This only looks at the high-water mark: the screen raises it when it renders
 * (`claimLevel`), so a screen that never opens, or opens in another tab first, costs nothing.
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
  const seen = await habits.enqueue((db) => readLevelSeen(db));
  if (level <= (seen ?? from)) return false;
  // Recorded before the screen is asked for, so a chunk that fails to load loses nothing.
  await habits.enqueue((db) => setLevelPending(db, level, from));
  ui.levelUpOpener = opener;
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
  // A mood on a new day can finish a quest: its own toast.
  if (prior === null) void import('./progress').then((m) => m.settle(opener));
  return sheet
    ? ''
    : prior !== null
      ? `Mood changed to ${moodWord(value, moodWordsOf(habits.prefs))}`
      : 'Mood saved';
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
  let ran = false;
  await habits.enqueue(async (db, ctx) => {
    ran = true;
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
  if (!ran) {
    // The store closed (or never opened) before the write could run: nothing was saved.
    failed = { ok: false, kind: 'other' };
    if (habits.today === date && same(habits.mood, optimistic)) habits.mood = before;
  }
  return failed ?? { ok: true };
}

/** Change a Game switch; it shows the new state at once and goes back if it didn't save. */
export async function setSwitch(
  key: SwitchKey,
  on: boolean,
): Promise<{ ok: true } | { ok: false; kind: 'full' | 'other' }> {
  const was = habits.settings[key];
  habits.settings = { ...habits.settings, [key]: on };
  let failed: 'full' | 'other' | null = null;
  let ran = false;
  await habits.enqueue(async (db, ctx) => {
    ran = true;
    try {
      await updateSettings(db, ctx, { [key]: on });
    } catch (e) {
      failed = failureKind(e);
      // Only this switch goes back: another one may have been tapped since.
      if (habits.settings[key] === on) habits.settings = { ...habits.settings, [key]: was };
    }
  });
  if (!ran) {
    failed = 'other';
    if (habits.settings[key] === on) habits.settings = { ...habits.settings, [key]: was };
  }
  return failed ? { ok: false, kind: failed } : { ok: true };
}

const SWITCH_KEY = 'switch';

const settingsOf = (level: GameIntensity): Pick<GameSettings, 'game' | 'full'> => ({
  game: level !== 'off',
  full: level === 'full',
});

/**
 * Set Off, Subtle or Full: the screen shows it at once and goes back when it didn't save. Turning
 * the game up from Off moves this device's level mark to the level it is at, so no Level-up shows
 * for XP earned while it was off.
 */
export async function setIntensity(level: GameIntensity): Promise<SaveOutcome> {
  const was = { game: habits.settings.game, full: habits.settings.full };
  const next = settingsOf(level);
  habits.settings = { ...habits.settings, ...next };
  let failed: 'full' | 'other' | null = null;
  let ran = false;
  await habits.enqueue(async (db, ctx) => {
    ran = true;
    try {
      await setGameIntensity(db, ctx, level);
      if (!was.game && next.game) await markLevelSeen(db, levelAt(habits.xp.total).level);
    } catch (e) {
      failed = failureKind(e);
    }
  });
  if (!ran) failed = 'other';
  if (failed && habits.settings.game === next.game && habits.settings.full === next.full)
    habits.settings = { ...habits.settings, ...was };
  return failed ? { ok: false, kind: failed } : { ok: true };
}

type SaveOutcome = { ok: true } | { ok: false; kind: 'full' | 'other' };

/**
 * A Settings switch tapped (P1-GameOffStates): a failure goes back with the not-saved toast, which
 * stays until closed, the next tap or another successful save.
 */
export async function flipSwitch(key: SwitchKey, label: string): Promise<void> {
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
      clearing === null
        ? 'Your mood wasn’t saved'
        : `Your mood is still ${moodWord(clearing, moodWordsOf(habits.prefs))}`,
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
