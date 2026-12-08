import type { Goal, LocalDate } from '../core';

/** The goals "Still here" lists: up to three, the most recently ticked first, then newest. */
export function stillHereGoals<G extends Pick<Goal, 'id' | 'created_hlc'>>(
  goals: readonly G[],
  lastMove: (id: string) => LocalDate | null,
  max = 3,
): { shown: G[]; more: number } {
  const sorted = [...goals].sort((a, b) => {
    const x = lastMove(a.id) ?? '';
    const y = lastMove(b.id) ?? '';
    if (x !== y) return x < y ? 1 : -1;
    return a.created_hlc < b.created_hlc ? 1 : a.created_hlc > b.created_hlc ? -1 : 0;
  });
  return { shown: sorted.slice(0, max), more: Math.max(0, sorted.length - max) };
}
