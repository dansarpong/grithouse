import { MAX_ENTRY_TAGS, MAX_TAG_CHARS } from './journal';

export interface TagUse {
  tag: string;
  n: number;
}

/** Tags of the given entries, A to Z. Spellings that differ only in case are one tag: the first spelling wins. */
export function tagsInUse(lists: readonly (readonly string[])[]): TagUse[] {
  const seen = new Map<string, TagUse>();
  for (const tags of lists)
    for (const tag of new Set(tags.map((t) => t.toLowerCase()))) {
      const cur = seen.get(tag);
      if (cur) cur.n++;
      else seen.set(tag, { tag: tags.find((t) => t.toLowerCase() === tag)!, n: 1 });
    }
  return [...seen.values()].sort((a, b) => a.tag.localeCompare(b.tag));
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** An entry's tags with `from` renamed to `to`; onto a tag it already has, the two become one. */
export function renameTag(tags: readonly string[], from: string, to: string): string[] {
  if (!tags.some((t) => same(t, from))) return [...tags];
  const out: string[] = [];
  for (const t of tags) {
    const next = same(t, from) ? to : t;
    if (!out.some((o) => same(o, next))) out.push(next);
  }
  return out;
}

export function removeTag(tags: readonly string[], tag: string): string[] {
  return tags.filter((t) => !same(t, tag));
}

/** Undo of a removal: the tag goes back at the end, unless the entry has it or is full. */
export function restoreTag(tags: readonly string[], tag: string): string[] {
  if (tags.some((t) => same(t, tag)) || tags.length >= MAX_ENTRY_TAGS) return [...tags];
  return [...tags, tag];
}

export type RenameCheck =
  { ok: true; tag: string } | { ok: false; reason: 'empty' | 'too-long' | 'unchanged' };

/** A typed new name: ends trimmed, runs of spaces made one, a comma never part of it (as in the editor). */
export function checkRename(typed: string, from: string): RenameCheck {
  const tag = typed.replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
  if (tag === '') return { ok: false, reason: 'empty' };
  if ([...tag].length > MAX_TAG_CHARS) return { ok: false, reason: 'too-long' };
  if (tag === from) return { ok: false, reason: 'unchanged' };
  return { ok: true, tag };
}

export const sameTags = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((t, i) => t === b[i]);

export type TagEdit = (tags: readonly string[]) => string[];
