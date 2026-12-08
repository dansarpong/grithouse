import { levelAt, type XpTotals } from '../core';
import { habits } from './habits.svelte';
import { ui } from './ui.svelte';

/** A buzz, if the Haptics switch is on and the device can. Reduced motion doesn't affect it. */
export function buzz(pattern: number | number[]): void {
  if (habits.settings.haptics && typeof navigator !== 'undefined') navigator.vibrate?.(pattern);
}

/** The tick's buzz, 10 ms. */
export const TICK_BUZZ = 10;
/** The level-up buzz: 30 ms, a 60 ms pause, 30 ms. */
export const LEVEL_BUZZ = [30, 60, 30];

/**
 * After something earned XP: opens the level-up screen if it crossed a level (one screen for the
 * highest reached), unless the game is off. `after` a Mood saved sheet it waits for the sheet to close.
 */
export function checkLevelUp(before: XpTotals, opener: HTMLElement | null, waitForSheet = false) {
  const after = habits.xp;
  const level = levelAt(after.total).level;
  if (!habits.settings.game || level <= levelAt(before.total).level) return;
  const up = level;
  ui.levelUpOpener = opener;
  buzz(LEVEL_BUZZ);
  if (waitForSheet) ui.levelUpWait = up;
  else ui.levelUp = up;
}
