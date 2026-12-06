import { PURGE_AFTER_DAYS, daysLeft } from '../core';

/**
 * "N days left", "1 day left", "Last day" (P1-DeletedStates), in calendar days from the time the
 * server last saw the tombstone. A tombstone it hasn't seen yet is never purged: all 30 days.
 */
export function daysLeftText(seenAt: string | null, now: Date): string {
  const days = seenAt === null ? PURGE_AFTER_DAYS : daysLeft(seenAt, now);
  if (days < 1) return 'Last day';
  if (days === 1) return '1 day left';
  return `${days} days left`;
}
