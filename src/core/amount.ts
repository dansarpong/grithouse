import { scheduleInForce, type CheckinEvent, type ScheduleVersion } from './habits';
import type { LocalDate } from './types';

export const MAX_AMOUNT = 1_000_000;
export const MAX_UNIT_LENGTH = 20;

export type AmountEvent = CheckinEvent & { value: number };
export type AmountVersion = ScheduleVersion & { quantity_target: number | null };

const inOrder = (a: CheckinEvent, b: CheckinEvent) =>
  a.created_hlc < b.created_hlc
    ? -1
    : a.created_hlc > b.created_hlc
      ? 1
      : a.id < b.id
        ? -1
        : a.id > b.id
          ? 1
          : 0;

/** The target of a day: the amount the schedule version in force that day asks for, null when none. */
export function targetOn(versions: readonly AmountVersion[], date: LocalDate): number | null {
  return scheduleInForce(versions, date)?.quantity_target ?? null;
}

/**
 * A day's total: adds minus removes (plan rule 3). Two offline "+10" logs both count. Replayed in
 * stamp order and never below 0, so a remove made when nothing was logged takes nothing.
 */
export function dayTotal(events: readonly AmountEvent[], habitId: string, date: LocalDate): number {
  const mine = events.filter(
    (e) => e.habit_id === habitId && e.local_date === date && !e.deleted_at,
  );
  let sum = 0;
  for (const e of mine.sort(inOrder))
    sum = Math.max(0, sum + (e.action === 'add' ? e.value : -e.value));
  return sum;
}

/**
 * Amount habits as ticks. A day of an amount habit is done when its total reaches that day's target, so
 * each of its (habit, day) pairs is turned into an add event at the log entry that first reached it, and
 * a remove event at the one that took it back under; everything that reads a day's state (week
 * figures, areas, freezes, goals, XP's "ever added") then treats it like a yes/no habit. Other
 * habits' events pass through unchanged. A day with no target (no schedule yet) is never done.
 */
export function tickEvents<E extends AmountEvent>(
  isAmount: (habitId: string) => boolean,
  targetFor: (habitId: string, date: LocalDate) => number | null,
  events: readonly E[],
): E[] {
  const out: E[] = [];
  const groups = new Map<string, E[]>();
  for (const e of events) {
    if (e.deleted_at) continue;
    if (!isAmount(e.habit_id)) {
      out.push(e);
      continue;
    }
    const key = `${e.habit_id}|${e.local_date}`;
    const list = groups.get(key);
    if (list) list.push(e);
    else groups.set(key, [e]);
  }
  for (const list of groups.values()) {
    const first = list[0]!;
    const target = targetFor(first.habit_id, first.local_date);
    if (target === null) continue;
    list.sort(inOrder);
    let sum = 0;
    let done = false;
    for (const e of list) {
      sum = Math.max(0, sum + (e.action === 'add' ? e.value : -e.value));
      if (sum >= target !== done) {
        done = !done;
        out.push({ ...e, id: `${e.id}:tick`, value: 1, action: done ? 'add' : 'remove' });
      }
    }
  }
  return out;
}
