import type { Checkin } from '../core';
import { habits } from './habits.svelte';

/**
 * Log an amount (M11). The count changes at once, from an entry the store holds in flight; the toast, its
 * XP chip and the errors come from a file fetched after, so Today doesn't carry them.
 */
export function logTap(
  id: string,
  date: string,
  n: number,
  action: Checkin['action'],
  setHot: (ids: string[]) => void,
): void {
  const total = habits.amountOf(id, date);
  const target = habits.targetOf(id, date) ?? 0;
  const reaches = action === 'add' && total < target && total + n >= target;
  const xpBefore = habits.xp.total;
  const gain = reaches ? habits.gainOf({ habit_id: id, local_date: date }) : 0;
  const goals = habits.goalsOfHabit(id).map((g) => [g.goal, g.progress.count] as const);
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const written = habits.logAmount(id, date, n, action);
  void import('./amount-tap').then((m) =>
    m.afterLog({
      id,
      date,
      n,
      action,
      total,
      target,
      xpBefore,
      gain,
      goals,
      opener,
      written,
      setHot,
    }),
  );
}
