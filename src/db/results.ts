import {
  addDays,
  createAppendOnly,
  type ActivityEvent,
  type CheckinEvent,
  type LocalDate,
  type MoodCheckin,
  type RecordContext,
} from '../core';
import { latestMood } from './game';
import type { GritDb } from './schema';
import { appendRecord } from './write';

export interface WeekData {
  checkins: CheckinEvent[];
  moods: Record<LocalDate, MoodCheckin['mood']>;
  /** The day this week's review was recorded on; null when it wasn't. */
  reviewedOn: LocalDate | null;
}

/** What one week of Results reads that the store doesn't hold: its check-ins, moods and review. */
export async function loadWeekData(db: GritDb, week: LocalDate): Promise<WeekData> {
  const last = addDays(week, 6);
  return db.transaction('r', [db.checkin, db.mood_checkin, db.activity_event], async () => {
    const [checkins, moods, review] = await Promise.all([
      db.checkin
        .where('local_date')
        .between(week, last, true, true)
        .filter((c) => !c.deleted_at)
        .toArray(),
      db.mood_checkin
        .where('local_date')
        .between(week, last, true, true)
        .filter((m) => !m.deleted_at)
        .toArray(),
      db.activity_event.where('[kind+ref_id]').equals(['results_viewed', week]).first(),
    ]);
    const byDay = new Map<LocalDate, MoodCheckin[]>();
    for (const m of moods) byDay.set(m.local_date, [...(byDay.get(m.local_date) ?? []), m]);
    const out: WeekData['moods'] = {};
    for (const [date, events] of byDay) {
      const mood = latestMood(events);
      if (mood) out[date] = mood.mood;
    }
    return {
      checkins,
      moods: out,
      reviewedOn: review && !review.deleted_at ? review.local_date : null,
    };
  });
}

/**
 * Record the review of `week`: one `results_viewed` event per week, keyed by the week's
 * first day. True when this call made it, false when it was there already (another tab or device).
 */
export async function recordReview(
  db: GritDb,
  ctx: RecordContext,
  week: LocalDate,
  today: LocalDate,
): Promise<boolean> {
  return db.transaction('rw', [db.activity_event, db.outbox, db.meta], async () => {
    const have = await db.activity_event
      .where('[kind+ref_id]')
      .equals(['results_viewed', week])
      .first();
    if (have) return false;
    await appendRecord(db, ctx, 'activity_event', () =>
      createAppendOnly<ActivityEvent>(ctx, {
        kind: 'results_viewed',
        local_date: today,
        ref_id: week,
      }),
    );
    return true;
  });
}
