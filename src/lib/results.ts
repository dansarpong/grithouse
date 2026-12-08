import { levelAt, localDateOf, parseHlc, type Habit, type LocalDate } from '../core';
import { setLevelPending } from '../db/game';
import { recordReview } from '../db/results';
import { habits } from './habits.svelte';

/**
 * The review of `week`: one `results_viewed` event per week earns its XP once. A level it crosses
 * is left pending, so Today offers it on the next open (Results has no level-up screen). True
 * when this call recorded it; false when another tab or device had (the week still counts here).
 */
export async function reviewWeek(week: string): Promise<boolean> {
  const before = habits.xp.total;
  const done = await habits.enqueue((db, ctx) => recordReview(db, ctx, week, habits.today));
  if (!habits.xpData.reviews.includes(week))
    habits.xpData = { ...habits.xpData, reviews: [...habits.xpData.reviews, week] };
  if (!done) return false;
  const from = levelAt(before).level;
  const level = levelAt(habits.xp.total).level;
  if (habits.settings.game && level > from)
    await habits.enqueue((db) => setLevelPending(db, level, from));
  return true;
}

/** The day a habit was archived, from the stamp of that change; null when live or unstamped. */
export function archivedOn(h: Pick<Habit, 'archived' | 'field_hlc'>): LocalDate | null {
  const stamp = h.field_hlc?.archived;
  if (!h.archived || !stamp) return null;
  try {
    return localDateOf(new Date(parseHlc(stamp).physical));
  } catch {
    return null;
  }
}
