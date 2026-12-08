import { habits } from './habits.svelte';

/** A buzz, if the Haptics switch is on and the device can. Reduced motion doesn't affect it. */
export function buzz(pattern: number | number[]): void {
  if (habits.settings.haptics && typeof navigator !== 'undefined') navigator.vibrate?.(pattern);
}

/** The tick's buzz, 10 ms. */
export const TICK_BUZZ = 10;
