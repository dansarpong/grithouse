import { levelAt } from '../core';
import { setLevelPending } from '../db/game';
import { recordReview } from '../db/results';
import { habits } from './habits.svelte';

/**
 * The Sunday review of `week`: one `results_viewed` event per week earns its XP once. A level it
 * crosses is left pending, so Today offers it on the next open (Results has no level-up screen).
 * True when this call recorded it.
 */
export async function reviewWeek(week: string): Promise<boolean> {
  const before = habits.xp.total;
  const done = await habits.enqueue((db, ctx) => recordReview(db, ctx, week, habits.today));
  if (!done) return false;
  habits.xpData = { ...habits.xpData, reviews: [...habits.xpData.reviews, week] };
  const from = levelAt(before).level;
  const level = levelAt(habits.xp.total).level;
  if (habits.settings.game && level > from)
    await habits.enqueue((db) => setLevelPending(db, level, from));
  return true;
}
