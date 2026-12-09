import {
  canLogOn,
  createAppendOnly,
  dayTotal,
  HlcDriftError,
  maxHlc,
  MAX_AMOUNT,
  type Checkin,
  type LocalDate,
  type RecordContext,
} from '../core';
import type { GritDb } from './schema';
import { appendRecord } from './write';

/**
 * Log an amount for a day, or take some back (M11). An entry is always appended, never merged, so two
 * offline "+10" logs both count (plan rule 3): the day's total is adds minus removes. A removal can't
 * take more than the day holds on this device. Only today and the 6 days before it can be logged.
 */
export async function logAmount(
  db: GritDb,
  ctx: RecordContext,
  habitId: string,
  date: LocalDate,
  value: number,
  action: Checkin['action'],
  today: LocalDate,
): Promise<Checkin> {
  if (!canLogOn(date, today)) throw new RangeError(`${date} can't be logged on ${today}`);
  if (!Number.isInteger(value) || value < 1 || value > MAX_AMOUNT)
    throw new RangeError('An amount is a whole number from 1 to 1,000,000');
  return db.transaction('rw', db.habit, db.checkin, db.outbox, db.meta, async () => {
    const habit = await db.habit.get(habitId);
    if (!habit || habit.deleted_at || habit.kind !== 'quantity')
      throw new RangeError('Not an amount habit');
    const existing = (
      await db.checkin.where('[habit_id+local_date]').equals([habitId, date]).toArray()
    ).filter((c) => !c.deleted_at);
    if (action === 'remove' && value > dayTotal(existing, habitId, date))
      throw new RangeError('That is more than the day holds');
    return appendRecord(db, ctx, 'checkin', () => {
      const latest = existing.reduce<string | null>(
        (top, e) => (top === null ? e.created_hlc : maxHlc(top, e.created_hlc)),
        null,
      );
      if (latest) {
        try {
          ctx.clock.receive(latest);
        } catch (e) {
          if (!(e instanceof HlcDriftError)) throw e;
        }
      }
      return createAppendOnly<Checkin>(ctx, { habit_id: habitId, local_date: date, value, action });
    });
  });
}
