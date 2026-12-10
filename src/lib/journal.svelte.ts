import { liveQuery, type Subscription } from 'dexie';
import { levelAt, settingsId, type JournalEntry, type JournalKey, type LocalDate } from '../core';
import {
  JournalCryptoError,
  checkState,
  cryptoAvailable,
  decryptEntry,
  keyFor,
  kidOf,
  type EntryText,
  type Key,
  type Keyring,
} from '../core/journal-crypto';
import {
  removeTag,
  renameTag,
  restoreTag,
  tagsInUse,
  type TagEdit,
  type TagUse,
} from '../core/journal-tags';
import { setLevelPending } from '../db/game';
import { readLevelSeen } from '../db/game-settings';
import {
  JOURNAL_EARNED_KEY,
  countEntries,
  createJournalEntry,
  deleteJournalEntry,
  eraseJournal,
  isErased,
  openJournalFor,
  reencryptEntries,
  restoreJournalEntry,
  rowsToReencrypt,
  startPassphraseChange,
  turnOnJournal,
  updateJournalEntry,
  type EntryPatch,
  type NewEntry,
} from '../db/journal';
import {
  keepBoth,
  keepCurrent,
  undoKeepBoth,
  undoKeepCurrent,
  undoUseOther,
  useOther,
} from '../db/journal-review';
import { countTagged, readTagJob, retagEntries, saveTagJob, type TagJob } from '../db/journal-tags';
import type { GritDb } from '../db/schema';
import { auth } from './auth.svelte';
import { habits } from './habits.svelte';
import { settleLater } from './progress-lazy';
import { status } from './status.svelte';

/** Locks after this long in the background. */
export const AUTO_LOCK_MS = 15 * 60_000;
const UNLOCKED_KEY = 'journal_unlocked';
const BATCH = 20;

export type Phase =
  'loading' | 'unsupported' | 'arriving' | 'off' | 'newer' | 'damaged' | 'locked' | 'unlocked';

/** An entry as the screens see it: its stored row and its text, or null when it can't be read here. */
export interface Row {
  entry: JournalEntry;
  text: EntryText | null;
}

export type Failure = 'storage' | 'other';

/** Whether a failed write was the device running out of storage. */
export const failureOf = (e: unknown): Failure =>
  e instanceof DOMException && (e.name === 'QuotaExceededError' || e.code === 22)
    ? 'storage'
    : 'other';

const byDay = (a: JournalEntry, b: JournalEntry) =>
  a.local_date === b.local_date
    ? a.created_hlc < b.created_hlc
      ? 1
      : -1
    : a.local_date < b.local_date
      ? 1
      : -1;

class JournalStore {
  /** The account's key check, or null when the journal is off. */
  check = $state.raw<JournalKey | null>(null);
  /** The settings row has been read. */
  settled = $state(false);
  /** The key is in memory. */
  unlocked = $state(false);
  unlocking = $state(false);
  /** Every stored entry, ciphertext. */
  private stored = $state.raw<JournalEntry[]>([]);
  /** Entries that can be shown (kept versions included), decrypted. */
  rows = $state.raw<Row[]>([]);
  /** How many entries the account has, readable or not: the locked screen's count. */
  count = $state(0);
  /** This device has never unlocked this journal. */
  newDevice = $state(true);
  /** The last lock came from a new key check pulled from another device. */
  changedElsewhere = $state(false);
  /** The 5 XP of today: null until earned, its entry when this device earned it. */
  earned = $state.raw<{ id: string | null } | null>(null);
  /** The mood of each day that has one, for the list rows. */
  moods = $state.raw<Record<string, number>>({});
  /** Re-encrypting: the count while a change is running, null otherwise. */
  progress = $state<{ done: number; total: number } | null>(null);
  /** An interrupted passphrase change that Finish can carry on. */
  unfinished = $state<{ done: number; total: number } | null>(null);

  /** A tag rename or removal that is running: how many entries are done. */
  tagProgress = $state<{ done: number; total: number } | null>(null);
  /** An interrupted tag change that Finish can carry on. */
  tagUnfinished = $state<{ done: number; total: number } | null>(null);
  private tagJob: TagJob | null = null;

  private db: GritDb | null = null;
  private userId = '';
  private ring: Keyring | null = null;
  private stale: Key | null = null;
  private cache = new Map<string, EntryText | null>();
  private subs: Subscription[] = [];
  private busy = false;
  private again = false;
  private changing = false;
  private flushers = new Set<() => Promise<void>>();
  private hiddenAt = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private listening = false;

  phase = $derived.by((): Phase => {
    if (!cryptoAvailable()) return 'unsupported';
    if (!this.settled) return 'loading';
    if (!this.check) return habits.synced ? 'off' : 'arriving';
    const state = checkState(this.check);
    if (state !== 'ok') return state;
    return this.unlocked ? 'unlocked' : 'locked';
  });

  /** The tags the entries use, A to Z, with their entry counts; null while the journal is locked. */
  get tagCounts(): TagUse[] | null {
    return this.phase === 'unlocked'
      ? tagsInUse(this.entries.filter((r) => r.text).map((r) => r.text!.tags))
      : null;
  }

  /** Entries to list: the current versions, newest day first. */
  get entries(): Row[] {
    return this.rows.filter((r) => !r.entry.deleted_at && r.entry.conflict_of === null);
  }

  get deleted(): Row[] {
    return this.rows.filter((r) => r.entry.deleted_at && r.entry.conflict_of === null);
  }

  /** Deleted entries by their stored rows, so Recently deleted can list them while locked. */
  get storedDeleted(): JournalEntry[] {
    return this.stored.filter((e) => e.deleted_at && e.conflict_of === null && !isErased(e));
  }

  /** The versions kept beside an entry, newest first. */
  versionsOf(id: string): Row[] {
    return this.rows
      .filter((r) => !r.entry.deleted_at && r.entry.conflict_of === id)
      .sort((a, b) => (a.entry.field_hlc.body! < b.entry.field_hlc.body! ? 1 : -1));
  }

  get(id: string): Row | undefined {
    return this.rows.find((r) => r.entry.id === id);
  }

  /** Whether the row is stored at all, readable or not (its text may not be decrypted yet). */
  storedRow(id: string): JournalEntry | undefined {
    return this.stored.find((e) => e.id === id);
  }

  /** Live entries whose rows are in the database, whether or not they are shown yet. */
  get ready(): boolean {
    return this.settled;
  }

  /** The Settings row's value. */
  get on(): boolean {
    return !!this.check;
  }

  get current(): Key | null {
    return this.ring?.current ?? null;
  }

  /** Open for this account's database: idempotent, and starts over when the account or database changes. */
  use(): void {
    const db = habits.database;
    const id = auth.identity?.id;
    if (!db || !id) return;
    if (this.db === db && this.userId === id) return;
    this.reset();
    this.db = db;
    this.userId = id;
    let earnedSeen = false;
    this.subs = [
      liveQuery(() => db.user_settings.get(settingsId(id))).subscribe({
        next: (row) => {
          this.settled = true;
          this.checkChanged(row?.journal_key ?? null);
        },
        error: () => {},
      }),
      liveQuery(() => db.journal_entry.toArray()).subscribe({
        next: (rows) => {
          this.stored = rows;
          void this.refresh();
        },
        error: () => {},
      }),
      liveQuery(() => readEarned(db)).subscribe({
        next: (e) => {
          // Today's first entry just earned its XP: it can finish a quest or unlock an achievement.
          if (earnedSeen && this.earned === null && e !== null) settleLater();
          earnedSeen = true;
          this.earned = e;
        },
        error: () => {},
      }),
      liveQuery(() => db.mood_checkin.filter((m) => !m.deleted_at).toArray()).subscribe({
        next: (rows) => {
          const latest: Record<string, (typeof rows)[number]> = {};
          for (const m of rows) {
            const cur = latest[m.local_date];
            if (!cur || cur.created_hlc < m.created_hlc) latest[m.local_date] = m;
          }
          const out: Record<string, number> = {};
          for (const [day, m] of Object.entries(latest)) if (m.mood !== null) out[day] = m.mood;
          this.moods = out;
        },
        error: () => {},
      }),
      liveQuery(() => db.meta.get(UNLOCKED_KEY)).subscribe({
        next: (m) => (this.newDevice = !m),
        error: () => {},
      }),
    ];
    if (!this.listening && typeof document !== 'undefined') {
      this.listening = true;
      document.addEventListener('visibilitychange', () => this.visibility());
    }
  }

  /** Everything in memory goes: sign-out, another account, or the database closing. */
  reset(): void {
    for (const s of this.subs) s.unsubscribe();
    this.subs = [];
    this.db = null;
    this.userId = '';
    this.drop();
    this.stale = null;
    this.check = null;
    this.settled = false;
    this.stored = [];
    this.count = 0;
    this.earned = null;
    this.changedElsewhere = false;
    this.progress = null;
    this.unfinished = null;
    this.tagProgress = null;
    this.tagUnfinished = null;
    this.tagJob = null;
  }

  private drop(): void {
    this.ring = null;
    this.unlocked = false;
    this.cache.clear();
    this.rows = [];
  }

  private checkChanged(next: JournalKey | null): void {
    const before = this.check;
    this.check = next;
    if (!next) {
      // Turned off (here or on another device): nothing to read any more.
      if (this.unlocked) this.drop();
      this.unfinished = null;
      return;
    }
    const ring = this.ring;
    if (!ring || this.changing) return;
    // Another device finished a passphrase change: this key no longer opens new entries.
    if (!next.pending && kidOf(next) !== ring.current.kid && before) void this.lock(true);
  }

  /** Waits for what is open to save, then drops the key. */
  async lock(changed = false): Promise<void> {
    await Promise.all([...this.flushers].map((f) => f().catch(() => {})));
    if (changed && this.ring) this.stale = this.ring.current;
    this.drop();
    this.changedElsewhere = changed;
    this.unfinished = null;
  }

  /** A screen with unsaved text registers how to save it before the key goes. */
  onLock(flush: () => Promise<void>): () => void {
    this.flushers.add(flush);
    return () => this.flushers.delete(flush);
  }

  private visibility(): void {
    clearTimeout(this.timer);
    if (document.hidden) {
      this.hiddenAt = Date.now();
      this.timer = setTimeout(() => void this.lock(), AUTO_LOCK_MS);
    } else {
      if (this.hiddenAt && Date.now() - this.hiddenAt >= AUTO_LOCK_MS) void this.lock();
      this.hiddenAt = 0;
    }
  }

  private async refresh(): Promise<void> {
    if (this.busy) {
      this.again = true;
      return;
    }
    this.busy = true;
    try {
      do {
        this.again = false;
        await this.read();
      } while (this.again);
    } finally {
      this.busy = false;
    }
  }

  private async read(): Promise<void> {
    const live = this.stored.filter((e) => !isErased(e));
    this.count = live.filter((e) => !e.deleted_at && e.conflict_of === null).length;
    const ring = this.ring;
    if (!ring) return;
    const sorted = [...live].sort((a, b) =>
      (a.conflict_of === null) === (b.conflict_of === null) ? byDay(a, b) : a.conflict_of ? 1 : -1,
    );
    const keyOf = (e: JournalEntry) =>
      `${e.id}:${e.field_hlc.body ?? ''}:${(e.enc as { kid?: string }).kid ?? ''}`;
    let n = 0;
    for (const e of sorted) {
      const k = keyOf(e);
      if (this.cache.has(k)) continue;
      const key = keyFor(ring, e);
      let text: EntryText | null = null;
      if (key) {
        try {
          text = await decryptEntry(key, e);
        } catch {
          text = null;
        }
      }
      if (this.ring !== ring) return;
      this.cache.set(k, text);
      if (++n % BATCH === 0) await new Promise((r) => setTimeout(r, 0));
    }
    if (this.ring !== ring) return;
    this.rows = sorted.map((entry) => ({ entry, text: this.cache.get(keyOf(entry)) ?? null }));
    if (this.unfinished)
      void this.countLeft().then((t) => {
        if (this.unfinished && t) this.unfinished = t;
      });
  }

  /** Turn the journal on with a new passphrase. */
  async turnOn(passphrase: string, replace = false): Promise<void> {
    const db = this.db;
    if (!db) throw new Error('not open');
    const key = await habits.enqueue((d, ctx) => turnOnJournal(d, ctx, passphrase, replace), true);
    const check = (await db.user_settings.get(settingsId(this.userId)))?.journal_key;
    if (!key || !check) throw new Error('not turned on');
    this.ring = { current: { kid: kidOf(check), key }, previous: null };
    this.unlocked = true;
    this.changedElsewhere = false;
    await this.refresh();
    await habits.enqueue((d) => d.meta.put({ key: UNLOCKED_KEY, value: true }));
  }

  /** Unlock with a passphrase. Throws `wrong-passphrase`. */
  async unlock(passphrase: string): Promise<void> {
    const db = this.db;
    if (!db || this.unlocking) return;
    this.unlocking = true;
    try {
      const opened = await openJournalFor(db, this.userId, passphrase);
      let ring = opened;
      // The key this device used before another device changed the passphrase: what it saved with it is
      // re-encrypted under the new one before it syncs.
      if (this.stale && this.stale.kid !== opened.current.kid && !opened.previous)
        ring = { current: opened.current, previous: this.stale };
      this.ring = ring;
      this.unlocked = true;
      await this.refresh();
      await habits.enqueue((d) => d.meta.put({ key: UNLOCKED_KEY, value: true }));
      this.changedElsewhere = false;
      const pending = !!this.check?.pending;
      if (ring.previous) {
        if (pending) this.unfinished = await this.countLeft();
        else void this.runChange(ring, true);
        if (pending && this.unfinished && this.unfinished.done === this.unfinished.total)
          void this.runChange(ring, true);
      }
      this.stale = null;
      void this.loadTagJob();
    } finally {
      this.unlocking = false;
    }
  }

  private async countLeft(): Promise<{ done: number; total: number } | null> {
    const db = this.db;
    const ring = this.ring;
    if (!db || !ring) return null;
    const total = this.stored.filter((e) => !isErased(e)).length;
    const left = (await rowsToReencrypt(db, ring)).length;
    return { done: total - left, total };
  }

  /** Change the passphrase: the new check first, then every entry again under the new key. */
  async changePassphrase(current: string, next: string): Promise<void> {
    const db = this.db;
    if (!db) throw new Error('not open');
    this.changing = true;
    try {
      const ring = await habits.enqueue(
        (d, ctx) => startPassphraseChange(d, ctx, current, next),
        true,
      );
      if (!ring) throw new Error('not changed');
      this.ring = ring;
      this.unlocked = true;
      await this.runChange(ring, false);
    } finally {
      this.changing = false;
    }
  }

  /** Carry on an interrupted change. */
  async finish(): Promise<void> {
    const ring = this.ring;
    if (!ring || this.changing) return;
    this.changing = true;
    try {
      await this.runChange(ring, false);
    } finally {
      this.changing = false;
    }
  }

  private runningChange: Promise<void> | null = null;

  private runChange(ring: Keyring, silent: boolean): Promise<void> {
    if (this.runningChange) return this.runningChange;
    const run = async () => {
      const total = this.stored.filter((e) => !isErased(e)).length;
      if (!silent) this.progress = { done: 0, total };
      try {
        let last = Infinity;
        for (;;) {
          const left = await habits.enqueue((d, ctx) => reencryptEntries(d, ctx, ring, 20), true);
          if (left === undefined) throw new Error('store closed');
          if (!silent) this.progress = { done: total - left, total };
          if (left === 0) break;
          // A row that cannot be re-encrypted would spin for ever: stop, and offer Finish.
          if (left >= last) {
            this.unfinished = { done: total - left, total };
            return;
          }
          last = left;
        }
        if (this.ring === ring) this.ring = { current: ring.current, previous: null };
        this.unfinished = null;
      } finally {
        this.progress = null;
        this.runningChange = null;
      }
    };
    this.runningChange = run();
    return this.runningChange;
  }

  private async loadTagJob(): Promise<void> {
    const db = this.db;
    const ring = this.ring;
    if (!db || !ring) return;
    const job = await readTagJob(db);
    if (!job || this.tagProgress) return;
    const left = await countTagged(db, ring, editOf(job));
    if (this.ring !== ring) return;
    if (left === 0) {
      await habits.enqueue((d) => saveTagJob(d, null));
      return;
    }
    this.tagJob = job;
    this.tagUnfinished = { done: Math.max(0, job.total - left), total: Math.max(job.total, left) };
  }

  /** Run a tag change in batches. A failure keeps it as unfinished for Finish and throws. Returns the entries it changed. */
  private async runTags(job: TagJob, only?: ReadonlySet<string>): Promise<string[]> {
    const db = this.db;
    const ring = this.ring;
    if (!db || !ring) throw new Error('The journal is locked');
    if (this.tagProgress) throw new Error('A tag change is already running');
    const edit = editOf(job);
    const total = Math.max(job.total, await countTagged(db, ring, edit, only));
    this.tagProgress = { done: 0, total };
    const changed: string[] = [];
    try {
      this.tagJob = job;
      await habits.enqueue((d) => saveTagJob(d, job), true);
      for (;;) {
        const r = await habits.enqueue(
          (d, ctx) => retagEntries(d, ctx, ring, edit, 20, only),
          true,
        );
        if (!r) throw new Error('store closed');
        changed.push(...r.changed);
        this.tagProgress = { done: total - r.left, total };
        if (r.left === 0) break;
        if (r.changed.length === 0) throw new Error('A tag change stopped');
      }
      await habits.enqueue((d) => saveTagJob(d, null), true);
      this.tagJob = null;
      this.tagUnfinished = null;
      return changed;
    } catch (e) {
      const left = this.tagProgress ? total - this.tagProgress.done : total;
      this.tagUnfinished = { done: total - left, total };
      throw e;
    } finally {
      this.tagProgress = null;
    }
  }

  /** How many entries carry the tag. */
  tagEntryCount(tag: string): number {
    return this.tagCounts?.find((t) => t.tag.toLowerCase() === tag.toLowerCase())?.n ?? 0;
  }

  async renameTag(from: string, to: string): Promise<void> {
    await this.runTags({ kind: 'rename', from, to, total: this.tagEntryCount(from) });
  }

  /** Take a tag off every entry: the entries it changed, for Undo. */
  async removeTag(tag: string): Promise<string[]> {
    return this.runTags({ kind: 'remove', tag, total: this.tagEntryCount(tag) });
  }

  /** Put a removed tag back on the entries it was taken from. */
  async restoreTag(tag: string, ids: string[]): Promise<void> {
    const db = this.db;
    const ring = this.ring;
    if (!db || !ring) throw new Error('The journal is locked');
    const only = new Set(ids);
    const edit: TagEdit = (t) => restoreTag(t, tag);
    for (;;) {
      const r = await habits.enqueue((d, ctx) => retagEntries(d, ctx, ring, edit, 20, only), true);
      if (!r) throw new Error('store closed');
      if (r.left === 0 || r.changed.length === 0) break;
    }
  }

  /** Carry on an interrupted tag change. */
  async finishTags(): Promise<void> {
    const job = this.tagJob;
    if (!job) return;
    await this.runTags(job);
  }

  /** Start again and Turn off: every entry's text goes for good and the key check with it. */
  async erase(): Promise<void> {
    await habits.enqueue((d, ctx) => eraseJournal(d, ctx), true);
    this.drop();
    this.stale = null;
  }

  async entryCount(): Promise<number> {
    return this.db ? countEntries(this.db) : 0;
  }

  /** The level the XP of a write reached, kept for Today (a screen here never shows it). */
  private async levelAfter(before: number): Promise<void> {
    const from = levelAt(before).level;
    const level = levelAt(habits.xp.total).level;
    if (!habits.settings.game || level <= from) return;
    const seen = await habits.enqueue((d) => readLevelSeen(d));
    if (level <= (seen ?? from)) return;
    await habits.enqueue((d) => setLevelPending(d, level, from));
  }

  private requireKey(): Key {
    if (!this.ring) throw new Error('The journal is locked');
    return this.ring.current;
  }

  async create(input: NewEntry): Promise<JournalEntry> {
    const key = this.requireKey();
    const before = habits.xp.total;
    const row = await habits.enqueue(
      (d, ctx) => createJournalEntry(d, ctx, key, input, habits.today),
      true,
    );
    if (!row) throw new Error('not saved');
    await this.levelAfter(before);
    return row;
  }

  async update(id: string, patch: EntryPatch): Promise<JournalEntry | null> {
    const key = this.requireKey();
    const before = habits.xp.total;
    const row = await habits.enqueue(
      (d, ctx) => updateJournalEntry(d, ctx, key, id, patch, habits.today),
      true,
    );
    await this.levelAfter(before);
    return row ?? null;
  }

  async remove(id: string): Promise<boolean> {
    const row = await habits.enqueue((d, ctx) => deleteJournalEntry(d, ctx, id), true);
    return !!row;
  }

  async restore(id: string): Promise<boolean> {
    const row = await habits.enqueue((d, ctx) => restoreJournalEntry(d, ctx, id), true);
    return !!row;
  }

  // Conflict outcomes. Each returns what its Undo needs.
  async resolveKeepCurrent(ids: string[]): Promise<() => Promise<void>> {
    await habits.enqueue((d, ctx) => keepCurrent(d, ctx, ids), true);
    return async () => void (await habits.enqueue((d, ctx) => undoKeepCurrent(d, ctx, ids), true));
  }

  async resolveUseOther(
    entryId: string,
    other: Row,
    replaced: EntryText,
  ): Promise<() => Promise<void>> {
    const key = this.requireKey();
    const text = other.text!;
    await habits.enqueue((d, ctx) => useOther(d, ctx, key, entryId, other.entry.id, text), true);
    return async () =>
      void (await habits.enqueue(
        (d, ctx) => undoUseOther(d, ctx, key, entryId, other.entry.id, replaced),
        true,
      ));
  }

  async resolveKeepBoth(other: Row): Promise<() => Promise<void>> {
    const key = this.requireKey();
    const text = other.text!;
    const before = other.entry;
    const named = text.title.trim();
    const title = named ? `${named} (other version)` : '(other version)';
    await habits.enqueue((d, ctx) => keepBoth(d, ctx, key, before.id, { ...text, title }), true);
    return async () => void (await habits.enqueue((d, ctx) => undoKeepBoth(d, ctx, before), true));
  }

  get online(): boolean {
    return status.online;
  }

  today(): LocalDate {
    return habits.today;
  }
}

const editOf = (job: TagJob): TagEdit =>
  job.kind === 'rename'
    ? (tags) => renameTag(tags, job.from, job.to)
    : (tags) => removeTag(tags, job.tag);

async function readEarned(db: GritDb): Promise<{ id: string | null } | null> {
  const today = habits.today;
  const had = await db.activity_event
    .where('[kind+ref_id]')
    .equals(['journal_entry', today])
    .count();
  if (had === 0) return null;
  const mine = (await db.meta.get(JOURNAL_EARNED_KEY))?.value as
    { day?: string; id?: string } | undefined;
  return { id: mine?.day === today && mine.id ? mine.id : null };
}

export const journal = new JournalStore();

// The key and every decrypted text go when the account's data closes (sign-out, another account).
$effect.root(() => {
  $effect(() => {
    if (!habits.ready) journal.reset();
  });
});

export { JournalCryptoError };
