import { parseHlc } from '../core/hlc';
import type { EntryText } from '../core/journal-crypto';
import { MAX_ENTRY_CHARS } from '../core/journal';
import { fromLocalDate, shortDate } from './dates';

/** What the list row shows: the title, or the body's first line when there is none, then up to two lines of the rest. */
export function rowText(text: EntryText): { title: string; excerpt: string } {
  const lines = text.body
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const title = text.title.trim();
  if (title) return { title, excerpt: lines.join(' ').slice(0, 280) };
  return { title: lines[0] ?? '', excerpt: lines.slice(1).join(' ').slice(0, 280) };
}

/** "Sun 6 Dec" */
export const rowDate = (day: string): string => shortDate(fromLocalDate(day));

/** "December 2026" */
export const monthHeading = (day: string): string =>
  fromLocalDate(day).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

/** "Sunday 6 December" */
export const entryDate = (day: string): string =>
  fromLocalDate(day)
    .toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
    .replace(',', '');

/** "Sun 6 Dec, 21:42", or "Today, 21:42": when a version was last edited, from its stamp. */
export function versionTime(stamp: string, now: Date = new Date()): string {
  const at = new Date(parseHlc(stamp).physical);
  const clock = at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const same = at.toDateString() === now.toDateString();
  return `${same ? 'Today' : shortDate(at)}, ${clock}`;
}

export function groupByMonth<T extends { day: string }>(
  rows: readonly T[],
): { heading: string; rows: T[] }[] {
  const out: { heading: string; rows: T[] }[] = [];
  for (const r of rows) {
    const heading = monthHeading(r.day);
    const last = out[out.length - 1];
    if (last && last.heading === heading) last.rows.push(r);
    else out.push({ heading, rows: [r] });
  }
  return out;
}

/** Tags of the given entries, most used first, then A to Z. */
export function tagCounts(lists: readonly (readonly string[])[]): { tag: string; n: number }[] {
  const seen = new Map<string, { tag: string; n: number }>();
  for (const tags of lists)
    for (const tag of tags) {
      const key = tag.toLowerCase();
      const cur = seen.get(key);
      if (cur) cur.n++;
      else seen.set(key, { tag, n: 1 });
    }
  return [...seen.values()].sort((a, b) => b.n - a.n || a.tag.localeCompare(b.tag));
}

/** Tags already used that contain what is typed, most used first, at most 5. */
export function suggestTags(
  counts: readonly { tag: string; n: number }[],
  typed: string,
): string[] {
  const q = typed.trim().toLowerCase();
  if (!q) return [];
  return counts
    .filter((c) => c.tag.toLowerCase().includes(q))
    .slice(0, 5)
    .map((c) => c.tag);
}

/** The count line under "Your journal is locked." */
export function waitingLine(n: number, kind: 'waiting' | 'here'): string {
  if (n === 0) return 'Enter your passphrase to write in it.';
  const count = n === 1 ? '1 entry is' : `${n} entries are`;
  const word = kind === 'here' ? 'here' : 'waiting';
  return kind === 'here'
    ? `${count} ${word}.`
    : `${count} ${word}. Enter your passphrase to read and write.`;
}

export const entriesWord = (n: number): string => (n === 1 ? '1 entry' : `${n} entries`);

/** The count line shows from 270,000 characters. */
export const SHOW_COUNT_FROM = 270_000;
export const charsLeft = (title: string, body: string): number =>
  MAX_ENTRY_CHARS - [...title].length - [...body].length;
