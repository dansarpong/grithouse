import type { GritDb } from './schema';

/** Whether a habit has any check-in at all, removed or not: an amount habit's kind locks then. */
export async function hasCheckins(db: GritDb, habitId: string): Promise<boolean> {
  return (
    (await db.checkin
      .where('[habit_id+local_date]')
      .between([habitId, ''], [habitId, '￿'])
      .count()) > 0
  );
}
