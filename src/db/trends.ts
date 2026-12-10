import type { Checkin, LocalDate } from '../core';
import { latestMood } from './game';
import type { GritDb } from './schema';

export interface TrendsLog {
  checkins: Checkin[];
  moods: { local_date: LocalDate; mood: number | null }[];
}

/** The whole log Trends is read from: every check-in and each day's latest mood. */
export async function loadTrendsLog(db: GritDb): Promise<TrendsLog> {
  const [checkins, events] = await db.transaction('r', [db.checkin, db.mood_checkin], () =>
    Promise.all([
      db.checkin.filter((c) => !c.deleted_at).toArray(),
      db.mood_checkin.filter((m) => !m.deleted_at).toArray(),
    ]),
  );
  const days = new Map<LocalDate, typeof events>();
  for (const e of events) days.set(e.local_date, [...(days.get(e.local_date) ?? []), e]);
  return {
    checkins,
    moods: [...days].map(([local_date, list]) => ({
      local_date,
      mood: latestMood(list)?.mood ?? null,
    })),
  };
}
