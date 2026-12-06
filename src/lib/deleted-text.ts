import { daysLeft } from '../core';

/** "N days left", "1 day left", "Last day" (P1-DeletedStates), counted in calendar days. */
export function daysLeftText(deletedAt: string, now: Date): string {
  const days = daysLeft(deletedAt, now);
  if (days < 1) return 'Last day';
  if (days === 1) return '1 day left';
  return `${days} days left`;
}
