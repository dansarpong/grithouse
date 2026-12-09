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

/** The not-found sentence's span: "for 12 more days" from 48 hours, "for 1 more day" from 24, then "for less than a day". */
export function moreDaysText(days: number): string {
  if (days < 1) return 'for less than a day';
  return days === 1 ? 'for 1 more day' : `for ${days} more days`;
}
