import { hoursLeft } from '../core';

/** "N days left" from 48 hours, "1 day left" from 24 to 48 hours, "Last day" in the final 24 (P1-DeletedStates). */
export function daysLeftText(deletedAt: string, now: Date): string {
  const hours = hoursLeft(deletedAt, now);
  if (hours < 24) return 'Last day';
  if (hours < 48) return '1 day left';
  return `${Math.floor(hours / 24)} days left`;
}
