import { PURGE_AFTER_DAYS, daysLeft } from '../core';

/**
 * "N days left", "1 day left", "Last day" (P1-DeletedStates), counted down to the purge: 30 days after
 * the server saw the delete. One it hasn't seen yet is never purged: all 30 days. "Last day" holds
 * after the purge time until the row leaves.
 */
export function daysLeftText(seenAt: string | null, now: Date): string {
  const days = seenAt === null ? PURGE_AFTER_DAYS : daysLeft(seenAt, now);
  if (days < 1) return 'Last day';
  if (days === 1) return '1 day left';
  return `${days} days left`;
}
