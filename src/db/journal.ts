import {
  createAppendOnly,
  createRecord,
  setDeleted,
  settingsId,
  updateRecord,
  uuid7,
  type ActivityEvent,
  type JournalEntry,
  type LocalDate,
  type RecordContext,
  type UserSettings,
} from '../core';
import {
  MAX_ENTRY_CHARS,
  MAX_ENTRY_TAGS,
  MAX_TAG_CHARS,
  MAX_TITLE,
  dominates,
  nextVector,
  vectorOf,
} from '../core/journal';
import {
  beginChange,
  createJournalKey,
  decryptEntry,
  encryptEntry,
  finishedCheck,
  keyFor,
  openJournal,
  unlockJournalKey,
  type EntryText,
  type Key,
  type Keyring,
} from '../core/journal-crypto';
import { createSettings } from '../core/settings';
import { keepLosingVersion } from './journal-conflict';
import type { GritDb } from './schema';
import { appendRecord, writeRecord } from './write';

/** The database's cap on the ciphertext column (`journal_entry.body`). */
export const MAX_CIPHERTEXT = 500_000;

/** A bare key (tests) or a key with its id, which entries then record so a passphrase change can find them. */
const unpack = (k: CryptoKey | Key): { key: CryptoKey; kid?: string } =>
  'kid' in k ? { key: k.key, kid: k.kid } : { key: k };

const TABLES = (db: GritDb) => [db.journal_entry, db.activity_event, db.outbox, db.meta];

/**
 * Turn the journal on: derive the key from the passphrase, store its check in the account's settings
 * row and return the key (held by the caller in memory only). Refuses when the account already has
 * a check, so a second device never replaces the first one's key.
 */
export async function turnOnJournal(
  db: GritDb,
  ctx: RecordContext,
  passphrase: string,
  replace = false,
): Promise<CryptoKey> {
  const existing = await db.user_settings.get(settingsId(ctx.userId));
  if (existing?.journal_key && !(replace && (await noLiveEntries(db))))
    throw new Error('The journal is already on for this account');
  const { key, check } = await createJournalKey(passphrase);
  await db.transaction('rw', [db.user_settings, db.journal_entry, db.outbox, db.meta], async () => {
    const row = await db.user_settings.get(settingsId(ctx.userId));
    if (row?.journal_key && !(replace && (await noLiveEntries(db))))
      throw new Error('The journal is already on for this account');
    await writeRecord(db, ctx, 'user_settings', () => {
      const base = row ?? createSettings(ctx.userId, ctx.deviceId);
      const change = updateRecord(ctx, base, { journal_key: check });
      return row ? change : { record: change.record, fields: Object.keys(change.record.field_hlc) };
    });
  });
  return key;
}

/** Start again with no entries replaces the old key check (a forgotten passphrase protects nothing). */
const noLiveEntries = async (db: GritDb) =>
  (await db.journal_entry
    .filter((e) => !isErased(e) && !e.deleted_at && e.conflict_of === null)
    .count()) === 0;

/** The key for a passphrase against the account's stored check; throws `wrong-passphrase` if it differs. */
export async function unlockJournal(
  db: GritDb,
  userId: string,
  passphrase: string,
): Promise<CryptoKey> {
  const check = (await db.user_settings.get(settingsId(userId)))?.journal_key;
  if (!check) throw new Error('The journal is not on for this account');
  return unlockJournalKey(passphrase, check);
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Mirrors the design's limits and the database's, so a bad write fails here rather than stalling the queue. */
function assertText(text: EntryText): void {
  if ([...text.title].length > MAX_TITLE) throw new RangeError('The title is too long');
  if ([...text.title].length + [...text.body].length > MAX_ENTRY_CHARS)
    throw new RangeError('The entry is too long');
  if (text.tags.length > MAX_ENTRY_TAGS) throw new RangeError('Too many tags');
  if (text.tags.some((t) => [...t].length > MAX_TAG_CHARS))
    throw new RangeError('A tag is too long');
}

const hasText = (t: EntryText) => t.title.trim() !== '' || t.body.trim() !== '';

export const JOURNAL_EARNED_KEY = 'journal_earned';

/**
 * +5 XP once per day that has a journal entry: the first save with text on a local day writes one
 * `journal_entry` event whose `ref_id` is that day (the unique key absorbs a second device's), whatever
 * date the entry carries. Never taken back: deleting the entry keeps the event. `meta.journal_earned`
 * remembers, on this device only, which entry earned today's, for its "+5 XP earned today" line.
 */
async function recordEntryXp(db: GritDb, ctx: RecordContext, id: string, today: LocalDate) {
  const had = await db.activity_event
    .where('[kind+ref_id]')
    .equals(['journal_entry', today])
    .count();
  if (had > 0) return;
  await appendRecord(db, ctx, 'activity_event', () =>
    createAppendOnly<ActivityEvent>(ctx, {
      kind: 'journal_entry',
      local_date: today,
      ref_id: today,
    }),
  );
  await db.meta.put({ key: JOURNAL_EARNED_KEY, value: { day: today, id } });
}

export interface NewEntry extends EntryText {
  local_date: LocalDate;
}

/** A new entry: encrypted before anything is stored, so no plain text touches IndexedDB or the outbox. */
export async function createJournalEntry(
  db: GritDb,
  ctx: RecordContext,
  keyArg: CryptoKey | Key,
  input: NewEntry,
  today: LocalDate,
): Promise<JournalEntry> {
  if (!DATE.test(input.local_date)) throw new RangeError('Not a date');
  assertText(input);
  const id = (ctx.newId ?? uuid7)();
  const { key, kid } = unpack(keyArg);
  const sealed = await encryptEntry(key, input, id, nextVector({}, ctx.deviceId), kid);
  if (sealed.body.length > MAX_CIPHERTEXT) throw new RangeError('The entry is too long');
  return db.transaction('rw', TABLES(db), async () => {
    const record = await writeRecord(db, ctx, 'journal_entry', () => ({
      record: createRecord<JournalEntry>(
        { ...ctx, newId: () => id },
        {
          local_date: input.local_date,
          body: sealed.body,
          enc: sealed.enc,
          tags: [],
          conflict_of: null,
        },
      ),
      fields: ['*'],
    }));
    if (hasText(input)) await recordEntryXp(db, ctx, id, today);
    return record;
  });
}

export interface EntryPatch {
  /** The whole new text with its tags; omitted when only the date changes. */
  text?: EntryText;
  local_date?: LocalDate;
  /** Resolving a conflict is not writing: it earns nothing. */
  noXp?: boolean;
  /**
   * The stored entry the edited text was made from (what an open editor loaded or last showed). A save
   * over a text that has since changed under it (a pull) keeps that text as a version of the entry
   * (plan rule 6) instead of replacing it unseen.
   */
  base?: JournalEntry;
}

/**
 * Save an edit. A text change makes a new version: its vector is the stored one plus one edit by this
 * device, which is what lets sync tell an edit made from the current text from one made beside it.
 * Encryption is async, so the entry is re-read in the write and the save retried if another tab or a
 * pull changed its text meanwhile (the vector must come from the text that is really being replaced).
 */
export async function updateJournalEntry(
  db: GritDb,
  ctx: RecordContext,
  keyArg: CryptoKey | Key,
  id: string,
  patch: EntryPatch,
  today: LocalDate,
): Promise<JournalEntry | null> {
  if (patch.local_date !== undefined && !DATE.test(patch.local_date))
    throw new RangeError('Not a date');
  if (patch.text) assertText(patch.text);
  const { key, kid } = unpack(keyArg);
  for (let attempt = 0; attempt < 5; attempt++) {
    const seen = await db.journal_entry.get(id);
    if (!seen || seen.deleted_at) return null;
    const sealed = patch.text
      ? await encryptEntry(
          key,
          patch.text,
          id,
          nextVector(vectorOf(patch.base ?? seen), ctx.deviceId),
          kid,
        )
      : null;
    if (sealed && sealed.body.length > MAX_CIPHERTEXT)
      throw new RangeError('The entry is too long');
    const saved = await db.transaction('rw', TABLES(db), async () => {
      const current = await db.journal_entry.get(id);
      if (!current || current.deleted_at) return 'gone' as const;
      if (current.field_hlc.body !== seen.field_hlc.body) return 'changed' as const;
      const record = await writeRecord(db, ctx, 'journal_entry', () =>
        updateRecord(ctx, current, {
          ...(sealed ? { body: sealed.body, enc: sealed.enc } : {}),
          ...(patch.local_date ? { local_date: patch.local_date } : {}),
          // Editing a kept version makes it a version of its own, so its text is no longer "the other one".
          ...(sealed && current.conflict_of !== null ? { conflict_of: null } : {}),
        }),
      );
      if (sealed && patch.base && current.field_hlc.body !== patch.base.field_hlc.body) {
        // The text under the editor changed since it was loaded and this save did not see it (its vector
        // does not cover it): it is kept as a version, whatever the stamps say, since this write replaced it.
        const seenVector = vectorOf(record);
        const theirs = vectorOf(current);
        if (Object.keys(theirs).length === 0 || !dominates(seenVector, theirs))
          await keepLosingVersion(db, ctx, record, current);
      }
      if (patch.text && !patch.noXp && hasText(patch.text)) await recordEntryXp(db, ctx, id, today);
      return record;
    });
    if (saved === 'gone') return null;
    if (saved !== 'changed') return saved;
  }
  throw new Error('The entry kept changing while it was being saved');
}

export async function deleteJournalEntry(
  db: GritDb,
  ctx: RecordContext,
  id: string,
): Promise<JournalEntry | null> {
  return db.transaction('rw', TABLES(db), async () => {
    const current = await db.journal_entry.get(id);
    if (!current || current.deleted_at) return null;
    return writeRecord(db, ctx, 'journal_entry', () => ({
      record: setDeleted(ctx, current, new Date().toISOString()),
      fields: ['deleted_at'],
    }));
  });
}

export async function restoreJournalEntry(
  db: GritDb,
  ctx: RecordContext,
  id: string,
): Promise<JournalEntry | null> {
  return db.transaction('rw', TABLES(db), async () => {
    const current = await db.journal_entry.get(id);
    if (!current || !current.deleted_at) return null;
    return writeRecord(db, ctx, 'journal_entry', () => ({
      record: setDeleted(ctx, current, null),
      fields: ['deleted_at'],
    }));
  });
}

/** Stored entries (ciphertext), newest day first. Nothing here is readable without the key. */
export async function loadJournalEntries(db: GritDb): Promise<JournalEntry[]> {
  const rows = await db.journal_entry.filter((e) => !e.deleted_at).toArray();
  return rows.sort((a, b) =>
    a.local_date === b.local_date
      ? a.created_hlc < b.created_hlc
        ? 1
        : -1
      : a.local_date < b.local_date
        ? 1
        : -1,
  );
}

/** Decrypt for display. The result lives in memory only. */
export const readJournalEntry = (key: CryptoKey, entry: JournalEntry): Promise<EntryText> =>
  decryptEntry(key, entry);

/** Marks an entry erased by Start again or Turn off: its text is gone, and Recently deleted doesn't list it. */
export const ERASED_TAG = 'erased';

export const isErased = (e: JournalEntry): boolean => e.tags.includes(ERASED_TAG);

/** Unlock against the account's stored check: the keyring (two keys while a passphrase change is unfinished). */
export async function openJournalFor(
  db: GritDb,
  userId: string,
  passphrase: string,
): Promise<Keyring> {
  const check = (await db.user_settings.get(settingsId(userId)))?.journal_key;
  if (!check) throw new Error('The journal is not on for this account');
  return openJournal(passphrase, check);
}

async function writeCheck(
  db: GritDb,
  ctx: RecordContext,
  check: UserSettings['journal_key'],
): Promise<void> {
  await db.transaction('rw', [db.user_settings, db.outbox, db.meta], async () => {
    const row = await db.user_settings.get(settingsId(ctx.userId));
    await writeRecord(db, ctx, 'user_settings', () => {
      const base = row ?? createSettings(ctx.userId, ctx.deviceId);
      const change = updateRecord(ctx, base, { journal_key: check });
      return row ? change : { record: change.record, fields: Object.keys(change.record.field_hlc) };
    });
  });
}

/** Every stored entry row that is not erased, deleted ones and kept versions included: all hold ciphertext. */
const allRows = (db: GritDb) => db.journal_entry.filter((e) => !isErased(e)).toArray();

/** Rows still under another key than the current one: what Finish has left to do. */
export async function rowsToReencrypt(db: GritDb, ring: Keyring): Promise<JournalEntry[]> {
  return (await allRows(db)).filter((e) => {
    const kid = (e.enc as { kid?: string }).kid;
    return kid !== ring.current.kid && ring.previous !== null;
  });
}

/**
 * Change the passphrase, first step: the new check (with its `pending` wraps) is stored and synced, so
 * every device can open the journal with either passphrase while the entries are re-encrypted.
 */
export async function startPassphraseChange(
  db: GritDb,
  ctx: RecordContext,
  currentPassphrase: string,
  newPassphrase: string,
): Promise<Keyring> {
  const check = (await db.user_settings.get(settingsId(ctx.userId)))?.journal_key;
  if (!check) throw new Error('The journal is not on for this account');
  const { check: next, keys } = await beginChange(currentPassphrase, check, newPassphrase);
  await writeCheck(db, ctx, next);
  return keys;
}

/**
 * Re-encrypt up to `limit` entries under the current key; the last call also removes `pending` from the
 * check. Each is a text edit by this device (the vector grows), so a concurrent edit elsewhere is kept as
 * a version instead of being overwritten by the older text in new clothes. Returns how many are left.
 */
export async function reencryptEntries(
  db: GritDb,
  ctx: RecordContext,
  ring: Keyring,
  limit = 20,
): Promise<number> {
  const todo = await rowsToReencrypt(db, ring);
  for (const row of todo.slice(0, limit)) {
    const old = keyFor(ring, row) ?? ring.previous?.key;
    if (!old) continue;
    let text: EntryText;
    try {
      text = await decryptEntry(old, row);
    } catch {
      continue;
    }
    const sealed = await encryptEntry(
      ring.current.key,
      text,
      (row.enc as { aid?: string }).aid ?? row.id,
      nextVector(vectorOf(row), ctx.deviceId),
      ring.current.kid,
    );
    await db.transaction('rw', TABLES(db), async () => {
      const current = await db.journal_entry.get(row.id);
      if (!current || current.field_hlc.body !== row.field_hlc.body) return;
      await writeRecord(db, ctx, 'journal_entry', () =>
        updateRecord(ctx, current, { body: sealed.body, enc: sealed.enc }),
      );
    });
  }
  const left = (await rowsToReencrypt(db, ring)).length;
  if (left === 0) {
    const check = (await db.user_settings.get(settingsId(ctx.userId)))?.journal_key;
    if (check?.pending && check.verifier.slice(0, 8) === ring.current.kid)
      await writeCheck(db, ctx, finishedCheck(check));
  }
  return left;
}

/** Entries that count for "N entries": current texts, not kept versions or erased ones. */
export async function countEntries(db: GritDb): Promise<number> {
  return db.journal_entry
    .filter((e) => !e.deleted_at && e.conflict_of === null && !isErased(e))
    .count();
}

/**
 * Start again and Turn off: every entry loses its text for good (the ciphertext is overwritten and the
 * row tombstoned, not listed in Recently deleted: nobody could read it there) and the key check is
 * cleared. Works offline; a device holding the old key locks when the cleared check reaches it.
 */
export async function eraseJournal(db: GritDb, ctx: RecordContext): Promise<void> {
  for (const row of await db.journal_entry.filter((e) => !isErased(e)).toArray()) {
    await db.transaction('rw', TABLES(db), async () => {
      const current = await db.journal_entry.get(row.id);
      if (!current || isErased(current)) return;
      const wiped = await writeRecord(db, ctx, 'journal_entry', () =>
        updateRecord(ctx, current, { body: '', enc: {}, tags: [ERASED_TAG] }),
      );
      if (!wiped.deleted_at)
        await writeRecord(db, ctx, 'journal_entry', () => ({
          record: setDeleted(ctx, wiped, new Date().toISOString()),
          fields: ['deleted_at'],
        }));
    });
  }
  await writeCheck(db, ctx, null);
}
