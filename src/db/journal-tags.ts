import { localDateOf, type JournalEntry, type RecordContext } from '../core';
import { sameTags, type TagEdit } from '../core/journal-tags';
import { decryptEntry, keyFor, type EntryText, type Keyring } from '../core/journal-crypto';
import { isErased, updateJournalEntry } from './journal';
import type { GritDb } from './schema';

/** An interrupted tag change, so the next unlock can carry on. Held on this device only. */
export const TAG_JOB_KEY = 'journal_tag_job';

export type TagJob =
  | { kind: 'rename'; from: string; to: string; total: number }
  | { kind: 'remove'; tag: string; total: number }
  | { kind: 'restore'; tag: string; ids: string[]; total: number };

/** The entries a tag change reaches: current versions that are live. Kept versions and deleted entries are left as they were. */
const candidates = async (db: GritDb): Promise<JournalEntry[]> =>
  db.journal_entry.filter((e) => !e.deleted_at && e.conflict_of === null && !isErased(e)).toArray();

async function readText(ring: Keyring, row: JournalEntry): Promise<EntryText | null> {
  const key = keyFor(ring, row);
  if (!key) return null;
  try {
    return await decryptEntry(key, row);
  } catch {
    return null;
  }
}

/** The entries that `edit` would change, with their text: what a rename or removal has still to do. */
async function pending(
  db: GritDb,
  ring: Keyring,
  edit: TagEdit,
  only?: ReadonlySet<string>,
): Promise<{ row: JournalEntry; text: EntryText }[]> {
  const out: { row: JournalEntry; text: EntryText }[] = [];
  for (const row of await candidates(db)) {
    if (only && !only.has(row.id)) continue;
    const text = await readText(ring, row);
    if (text && !sameTags(text.tags, edit(text.tags))) out.push({ row, text });
  }
  return out;
}

export async function countTagged(
  db: GritDb,
  ring: Keyring,
  edit: TagEdit,
  only?: ReadonlySet<string>,
): Promise<number> {
  return (await pending(db, ring, edit, only)).length;
}

/**
 * Apply `edit` to the tags of up to `limit` entries. Each is an ordinary text edit by this device
 * (version vector grown, `base` set, no XP), so a text changed on another device meanwhile is kept
 * as a version and never replaced unseen. Returns the ids it changed and how many are still to do.
 * An entry that cannot be read here is not counted: it would never finish.
 */
export async function retagEntries(
  db: GritDb,
  ctx: RecordContext,
  ring: Keyring,
  edit: TagEdit,
  limit = 20,
  only?: ReadonlySet<string>,
): Promise<{ changed: string[]; left: number }> {
  const todo = await pending(db, ring, edit, only);
  const changed: string[] = [];
  for (const { row, text } of todo.slice(0, limit)) {
    let base = row;
    let current = text;
    // A pull may change the text between reading and writing: read it again rather than overwrite it.
    for (let attempt = 0; attempt < 3; attempt++) {
      const fresh = await db.journal_entry.get(row.id);
      if (!fresh || fresh.deleted_at || fresh.conflict_of !== null) break;
      if (fresh.field_hlc.body !== base.field_hlc.body) {
        const again = await readText(ring, fresh);
        if (!again) break;
        base = fresh;
        current = again;
      }
      const tags = edit(current.tags);
      if (sameTags(tags, current.tags)) break;
      const saved = await updateJournalEntry(
        db,
        ctx,
        ring.current,
        row.id,
        { text: { ...current, tags }, noXp: true, base },
        localDateOf(new Date()),
      );
      if (saved) changed.push(row.id);
      break;
    }
  }
  return { changed, left: Math.max(0, todo.length - changed.length) };
}

export async function saveTagJob(db: GritDb, job: TagJob | null): Promise<void> {
  if (job) await db.meta.put({ key: TAG_JOB_KEY, value: job });
  else await db.meta.delete(TAG_JOB_KEY);
}

export async function readTagJob(db: GritDb): Promise<TagJob | null> {
  const v = (await db.meta.get(TAG_JOB_KEY))?.value as Partial<TagJob> | undefined;
  const total = typeof v?.total === 'number' ? v.total : 0;
  if (v?.kind === 'rename' && typeof v.from === 'string' && typeof v.to === 'string')
    return { kind: 'rename', from: v.from, to: v.to, total };
  if (v?.kind === 'remove' && typeof v.tag === 'string')
    return { kind: 'remove', tag: v.tag, total };
  const ids = (v as { ids?: unknown } | undefined)?.ids;
  if (v?.kind === 'restore' && typeof v.tag === 'string' && Array.isArray(ids))
    return {
      kind: 'restore',
      tag: v.tag,
      ids: ids.filter((i): i is string => typeof i === 'string'),
      total,
    };
  return null;
}
