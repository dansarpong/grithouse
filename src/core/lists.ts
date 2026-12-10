import type { LocalDate, ListItem, ListItemStatus, ListKind } from './types';

export const MAX_LIST_TITLE = 300;
export const MAX_LIST_NOTE = 5000;
/** The counters show from 85% of the limit. */
export const TITLE_COUNT_FROM = 255;
export const NOTE_COUNT_FROM = 4250;
/** The prefs key (one boolean) that turns both lists on. */
export const LISTS_PREF = 'module_lists';

export const STATUSES: readonly ListItemStatus[] = ['now', 'next', 'finished'];

const SECTION_NAMES: Record<ListKind, Record<ListItemStatus, string>> = {
  reading: { now: 'Reading now', next: 'Next', finished: 'Finished' },
  ideas: { now: 'Working on', next: 'Later', finished: 'Done' },
};

export const sectionName = (list: ListKind, status: ListItemStatus): string =>
  SECTION_NAMES[list][status];

export const listName = (list: ListKind): string => (list === 'reading' ? 'Reading' : 'Ideas');
export const thingName = (list: ListKind): string => (list === 'reading' ? 'book' : 'idea');

export const codePoints = (text: string): number => [...text].length;

export const liveItems = (items: readonly ListItem[], list: ListKind): ListItem[] =>
  items.filter((i) => i.list === list && !i.deleted_at);

/** The user's own order: sort_order, then creation, then id, so equal orders never flip. */
const byOrder = (a: ListItem, b: ListItem): number =>
  a.sort_order - b.sort_order ||
  (a.created_hlc < b.created_hlc ? -1 : a.created_hlc > b.created_hlc ? 1 : 0) ||
  (a.id < b.id ? -1 : 1);

/** Most recently finished first. */
const byFinished = (a: ListItem, b: ListItem): number => {
  const da = a.finished_on ?? '';
  const db = b.finished_on ?? '';
  if (da !== db) return da < db ? 1 : -1;
  return a.updated_hlc < b.updated_hlc ? 1 : a.updated_hlc > b.updated_hlc ? -1 : byOrder(a, b);
};

/** One section's items: now and next in the user's order, finished newest first. */
export function sectionItems(
  items: readonly ListItem[],
  list: ListKind,
  status: ListItemStatus,
): ListItem[] {
  const own = liveItems(items, list).filter((i) => i.status === status);
  return own.sort(status === 'finished' ? byFinished : byOrder);
}

/** Live items not finished: the tab and More counts. */
export const openCount = (items: readonly ListItem[], list: ListKind): number =>
  liveItems(items, list).filter((i) => i.status !== 'finished').length;

/** The note's first line, or '' when it has no text. */
export function firstLine(note: string | null): string {
  if (!note) return '';
  for (const line of note.split(/\r\n|\r|\n/)) if (line.trim() !== '') return line.trim();
  return '';
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Finished 2 Nov", with the year when it isn't this year's: "Finished 2 Nov 2025". */
export function finishedText(on: LocalDate | null, today: LocalDate): string {
  if (!on) return 'Finished';
  const [y, m, d] = on.split('-');
  const year = y === today.slice(0, 4) ? '' : ` ${Number(y)}`;
  return `Finished ${Number(d)} ${MONTHS[Number(m) - 1] ?? ''}${year}`;
}

/** A row's subline: the note's first line, or when finished the day it was. */
export function subOf(item: ListItem, today: LocalDate): string {
  return item.status === 'finished' ? finishedText(item.finished_on, today) : firstLine(item.note);
}

/** The order that puts a new item last in a section. */
export function lastOrder(items: readonly ListItem[], list: ListKind, status: ListItemStatus) {
  const own = liveItems(items, list).filter((i) => i.status === status);
  return own.length === 0 ? 0 : Math.max(...own.map((i) => i.sort_order)) + 1;
}

/**
 * The sort_order that moves the item at `index` of an ordered section one place (`-1` up, `1`
 * down): the midpoint of the two rows it lands between, or a step past the end. Null at the ends.
 */
export function orderForMove(
  section: readonly ListItem[],
  index: number,
  by: -1 | 1,
): number | null {
  const to = index + by;
  if (to < 0 || to >= section.length) return null;
  const near = section[to]!.sort_order;
  const beyond = section[to + by];
  return beyond ? (near + beyond.sort_order) / 2 : near + by;
}

export interface ListInput {
  title: string;
  note: string | null;
}

/** The "n of 300" counter: shown from the threshold on. */
export const showCount = (length: number, from: number): boolean => length >= from;

/** Mirrors the database checks, so a bad write fails here rather than stalling the sync queue. */
export function assertListInput(input: ListInput): void {
  if (input.title.trim() === '') throw new RangeError('A list item needs a title');
  if (codePoints(input.title) > MAX_LIST_TITLE) throw new RangeError('The title is too long');
  if (input.note && codePoints(input.note) > MAX_LIST_NOTE)
    throw new RangeError('The note is too long');
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Finished on: a real day, today or earlier. */
export function assertFinishedOn(on: LocalDate, today: LocalDate): void {
  if (!DATE.test(on) || Number.isNaN(Date.parse(`${on}T00:00:00Z`)))
    throw new RangeError('Not a date');
  if (on > today) throw new RangeError('A finished day is today or earlier');
}

/** The text under a Finished on field that can't be saved, or null. `partial` is a half-typed date (the bound value is empty then). */
export function finishedError(value: string, today: string, partial: boolean): string | null {
  if (partial) return 'Use a full date, like 2 Nov 2026.';
  if (value === '') return 'Give the day it was finished.';
  return value > today ? 'It can’t be later than today.' : null;
}
