import { localDateOf, parseHlc, type Habit, type LocalDate } from '../core';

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
