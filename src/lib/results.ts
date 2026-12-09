import { levelAt } from '../core';
import { setLevelPending } from '../db/game';
import { recordReview } from '../db/results';
import { habits } from './habits.svelte';
import { settleLater } from './progress-lazy';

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
  // A weekly review can unlock an achievement or finish a quest: its own toast.
  settleLater();
  const from = levelAt(before).level;
  const level = levelAt(habits.xp.total).level;
  if (habits.settings.game && level > from)
    await habits.enqueue((db) => setLevelPending(db, level, from));
  return true;
}

export { archivedOn } from './archived';
