import { DEFAULT_SECTIONS, type SectionId, type SectionPref } from './prefs';

export const SECTION_NAMES: Readonly<Record<SectionId, string>> = {
  areas: 'Area scores',
  mood: 'Mood',
  habits: 'Habits',
  tasks: 'Tasks due',
  freezes: 'Freezes',
  reading: 'Reading',
};

/** A section whose module is off isn't listed or shown; everything else is. */
export function listed(
  sections: readonly SectionPref[],
  modules: { tasks: boolean; lists: boolean },
): SectionPref[] {
  return sections.filter(
    (s) => (s.id !== 'tasks' || modules.tasks) && (s.id !== 'reading' || modules.lists),
  );
}

/** The ids Today shows, in order: listed and not hidden. Habits is always among them. */
export function shownIds(
  sections: readonly SectionPref[],
  modules: { tasks: boolean; lists: boolean },
): SectionId[] {
  return listed(sections, modules)
    .filter((s) => s.shown || s.id === 'habits')
    .map((s) => s.id);
}

/** Phone: one list. Laptop: Habits fills the main column, every other section stacks in the aside. */
export function columns(ids: readonly SectionId[]): { main: SectionId[]; aside: SectionId[] } {
  return { main: ids.filter((i) => i === 'habits'), aside: ids.filter((i) => i !== 'habits') };
}

/**
 * Move a section one place up or down among the listed ones (the unlisted keep their place
 * relative to each other, after the move). Returns the same array when it can't move.
 */
export function move(
  all: readonly SectionPref[],
  visible: readonly SectionPref[],
  id: SectionId,
  dir: -1 | 1,
): SectionPref[] {
  const at = visible.findIndex((s) => s.id === id);
  const to = at + dir;
  if (at < 0 || to < 0 || to >= visible.length) return [...all];
  return moveTo(all, visible, id, to);
}

/** Put a section at index `to` of the listed ones. */
export function moveTo(
  all: readonly SectionPref[],
  visible: readonly SectionPref[],
  id: SectionId,
  to: number,
): SectionPref[] {
  const order = visible.map((s) => s.id);
  const at = order.indexOf(id);
  if (at < 0) return [...all];
  const clamped = Math.max(0, Math.min(order.length - 1, to));
  order.splice(at, 1);
  order.splice(clamped, 0, id);
  const hidden = all.filter((s) => !order.includes(s.id));
  const byId = new Map(all.map((s) => [s.id, s]));
  return [...order.map((i) => ({ ...byId.get(i)! })), ...hidden.map((s) => ({ ...s }))];
}

/** Switch a section on or off; Habits can't be hidden. */
export function setShown(
  all: readonly SectionPref[],
  id: SectionId,
  shown: boolean,
): SectionPref[] {
  return all.map((s) => (s.id === id ? { ...s, shown: id === 'habits' ? true : shown } : { ...s }));
}

export const resetSections = (): SectionPref[] => DEFAULT_SECTIONS.map((s) => ({ ...s }));

/** The stored form: a list of [id, shown]. */
export const toStored = (all: readonly SectionPref[]): [SectionId, boolean][] =>
  all.map((s) => [s.id, s.shown]);

/** "Mood moved to position 2 of 6." (position among the listed sections). */
export function moved(id: SectionId, position: number, count: number): string {
  return `${SECTION_NAMES[id]} moved to position ${position} of ${count}.`;
}
