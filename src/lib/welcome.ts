import { daysBetween, type LocalDate } from '../core';

/** Days without a check-in before Welcome back shows. */
export const WELCOME_AFTER_DAYS = 7;

/**
 * Welcome back is due on the first open after a gap of 7 or more days since the latest check-in.
 * Never on an account with no check-in at all, and once per gap: `seen` is the latest check-in
 * date it was last shown for, so it comes back only after a new check-in is followed by another gap.
 */
export function welcomeDue(
  last: LocalDate | null,
  today: LocalDate,
  seen: LocalDate | null,
): boolean {
  return last !== null && last !== seen && daysBetween(last, today) >= WELCOME_AFTER_DAYS;
}
