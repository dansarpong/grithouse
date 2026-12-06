import { liveQuery } from 'dexie';
import { SvelteMap } from 'svelte/reactivity';
import { ui } from './ui.svelte';
import {
  canLogOn,
  dayState,
  localDateOf,
  type Checkin,
  type Habit,
  type HabitSchedule,
  type IsoWeekday,
  type LocalDate,
  type RecordContext,
} from '../core';
import {
  createHabit,
  deleteHabit,
  loadDayCheckins,
  loadDeletedHabits,
  readServerOffset,
  loadHabitData,
  loadRecordContext,
  PULL_REV_KEY,
  readTombstoneSeen,
  restoreHabit,
  setArchived,
  setCheckin,
  updateHabit,
  type GritDb,
  type HabitInput,
} from '../db';

const dateNow = () => localDateOf(new Date());

/** Why a tick didn't save: storage full is named, anything else just failed. */
export type SetDoneResult = { ok: true } | { ok: false; kind: 'full' | 'other' };

export function failureKind(e: unknown): 'full' | 'other' {
  const inner = (e as { inner?: { name?: string } } | null)?.inner;
  return (e as Error | null)?.name === 'QuotaExceededError' || inner?.name === 'QuotaExceededError'
    ? 'full'
    : 'other';
}

/**
 * Today's habits, schedules and recent check-ins, held in memory and written through to IndexedDB.
 * A tap changes what the screen shows at once (from `pending`) and the write follows, so the UI
 * never waits on the database.
 */
export class HabitsStore {
  ready = $state(false);
  habits = $state<Habit[]>([]);
  schedules = $state<HabitSchedule[]>([]);
  checkins = $state<Checkin[]>([]);
  /** Deleted habits inside their 30 days, most recently deleted first (Recently deleted). */
  deleted = $state<Habit[]>([]);
  /** How far the server's clock is ahead of this device's (ms), as the last sync measured; 0 until one did. */
  serverOffset = $state(0);
  /** When the server last saw each deleted habit's tombstone (`habit:<id>`): days left count from it. */
  deletedSeen = $state<Record<string, string>>({});
  weekStart = $state<IsoWeekday>(1);
  today = $state<LocalDate>(dateNow());
  /** The day Today is showing: today, or a past day picked in the week strip. */
  selected = $state<LocalDate>(this.today);

  private db: GritDb | null = null;
  private ctx: RecordContext | null = null;
  private userId = '';
  private pending = new SvelteMap<string, { done: boolean; n: number }>();
  /** Every queued write, one after another. Always resolves: a failed write must not stop the next. */
  private writes: Promise<unknown> = Promise.resolve();
  private seq = 0;
  /** Bumped when a write is queued and when one lands, so a read that began earlier is dropped. */
  private gen = 0;
  private reloadSeq = 0;

  async open(db: GritDb, userId: string): Promise<() => void> {
    this.close();
    this.db = db;
    this.userId = userId;
    const ctx = await loadRecordContext(db, userId);
    if (this.db !== db) return () => {};
    this.ctx = ctx;
    // A pull that lands while this first read runs must not be taken for the starting value.
    const revBefore = (await db.meta.get(PULL_REV_KEY))?.value;
    await this.reload();
    if (this.db !== db) return () => {};
    this.ready = true;
    const refresh = () => {
      if (document.visibilityState === 'hidden') return;
      this.rollOver();
      // A failed read keeps what is on screen; the next visit tries again.
      this.reload().catch(() => {});
    };
    document.addEventListener('visibilitychange', refresh);
    const timer = setInterval(() => this.rollOver(), 30_000);
    // Sync stores rows pulled from other devices, in this tab or another: show them.
    let first = true;
    // Every pull measures the server's clock again, rows or not.
    const offsetWatch = liveQuery(() => readServerOffset(db)).subscribe({
      next: (ms) => {
        if (this.db === db) this.serverOffset = ms ?? 0;
      },
      error: () => undefined,
    });
    const pulled = liveQuery(() => db.meta.get(PULL_REV_KEY)).subscribe({
      next: (row) => {
        if (first) {
          first = false;
          if (row?.value === revBefore) return;
        }
        this.reload().catch(() => {});
      },
      error: () => undefined,
    });
    return () => {
      document.removeEventListener('visibilitychange', refresh);
      clearInterval(timer);
      pulled.unsubscribe();
      offsetWatch.unsubscribe();
    };
  }

  close(): void {
    // A leftover toast names a habit of the account that is leaving.
    ui.dismissToast();
    this.db = null;
    this.ctx = null;
    this.ready = false;
    this.habits = [];
    this.schedules = [];
    this.checkins = [];
    this.deleted = [];
    this.serverOffset = 0;
    this.deletedSeen = {};
    this.pending.clear();
    this.writes = Promise.resolve();
    this.gen++;
  }

  /** Past midnight: today moves on, and a view that was on today follows it. */
  rollOver(): void {
    const now = dateNow();
    if (now === this.today) return;
    const followed = this.selected === this.today;
    this.today = now;
    if (followed || !canLogOn(this.selected, now)) this.selected = now;
  }

  async reload(): Promise<void> {
    const db = this.db;
    if (!db) return;
    const mine = ++this.reloadSeq;
    // A write queued while the read runs makes it stale: read again, and give up if it keeps moving.
    for (let attempt = 0; attempt < 3; attempt++) {
      await this.writes;
      const gen = this.gen;
      const [data, deleted, offset, seen] = await Promise.all([
        loadHabitData(db, this.userId, this.today),
        loadDeletedHabits(db),
        readServerOffset(db),
        readTombstoneSeen(db),
      ]);
      if (this.db !== db || mine !== this.reloadSeq) return;
      if (gen !== this.gen) continue;
      this.habits = data.habits;
      this.schedules = data.schedules;
      this.checkins = data.checkins;
      this.deleted = deleted;
      this.serverOffset = offset ?? 0;
      this.deletedSeen = seen;
      this.weekStart = data.weekStart;
      return;
    }
  }

  /** Resolves once every write queued so far has finished, failed or not. */
  idle(): Promise<unknown> {
    return this.writes;
  }

  /** The state the screen shows: a tap in flight counts as already done. */
  stateOf(habitId: string, date: LocalDate): 'done' | 'not_done' {
    const p = this.pending.get(`${habitId}|${date}`);
    if (p) return p.done ? 'done' : 'not_done';
    return dayState(this.checkins, habitId, date);
  }

  toggle(habitId: string, date: LocalDate): Promise<SetDoneResult> {
    return this.setDone(habitId, date, this.stateOf(habitId, date) !== 'done');
  }

  /** Put a day in a state. Days outside the logging window are refused, never queued. */
  async setDone(habitId: string, date: LocalDate, done: boolean): Promise<SetDoneResult> {
    if (!this.db || !this.ctx || !canLogOn(date, this.today)) return { ok: true };
    const key = `${habitId}|${date}`;
    const n = ++this.seq;
    const today = this.today;
    this.pending.set(key, { done, n });
    const outcome = await this.enqueue(async (db, ctx): Promise<SetDoneResult> => {
      try {
        let written: Checkin | null = null;
        let failed: SetDoneResult | null = null;
        try {
          written = await setCheckin(db, ctx, habitId, date, done, today);
        } catch (e) {
          // The box goes back to what is stored.
          failed = { ok: false, kind: failureKind(e) };
        }
        if (this.db !== db) return failed ?? { ok: true };
        if (written) this.checkins.push(written);
        else {
          // Refused, or another tab already wrote that state: show what is stored.
          try {
            const stored = await loadDayCheckins(db, habitId, date);
            if (this.db !== db) return failed ?? { ok: true };
            this.checkins = [
              ...this.checkins.filter((c) => c.habit_id !== habitId || c.local_date !== date),
              ...stored,
            ];
          } catch (e) {
            failed ??= { ok: false, kind: failureKind(e) };
          }
        }
        this.gen++;
        return failed ?? { ok: true };
      } finally {
        if (this.pending.get(key)?.n === n) this.pending.delete(key);
      }
    });
    // Skipped because the store closed or the account changed: nothing was written, nothing to say.
    return outcome ?? { ok: true };
  }

  habit(id: string): Habit | undefined {
    return this.habits.find((h) => h.id === id);
  }

  schedulesOf(habitId: string): HabitSchedule[] {
    return this.schedules.filter((s) => s.habit_id === habitId);
  }

  async create(input: HabitInput): Promise<void> {
    await this.enqueue(async (db, ctx) => {
      const { habit, schedule } = await createHabit(db, ctx, input, this.today);
      if (this.db !== db) return;
      this.habits = [...this.habits, habit];
      this.schedules = [...this.schedules, schedule];
      this.gen++;
    }, true);
  }

  async update(id: string, input: HabitInput): Promise<void> {
    await this.enqueue(async (db, ctx) => {
      const res = await updateHabit(db, ctx, id, input, this.today);
      if (!res || this.db !== db) return;
      this.habits = this.habits.map((h) => (h.id === id ? res.habit : h));
      if (res.schedule) this.schedules = [...this.schedules, res.schedule];
      this.gen++;
    }, true);
  }

  async setArchived(id: string, archived: boolean): Promise<Habit | null> {
    return (
      (await this.enqueue(async (db, ctx) => {
        const habit = await setArchived(db, ctx, id, archived);
        if (this.db !== db) return habit;
        if (habit) this.habits = this.habits.map((h) => (h.id === id ? habit : h));
        this.gen++;
        return habit;
      }, true)) ?? null
    );
  }

  /** Tombstone a habit: it leaves Today and All habits and waits in Recently deleted for 30 days. */
  async delete(id: string): Promise<Habit | null> {
    return (
      (await this.enqueue(async (db, ctx) => {
        const habit = await deleteHabit(db, ctx, id);
        if (this.db !== db || !habit) return habit;
        this.habits = this.habits.filter((h) => h.id !== id);
        this.deleted = [habit, ...this.deleted.filter((h) => h.id !== id)];
        this.gen++;
        return habit;
      }, true)) ?? null
    );
  }

  /** Bring a deleted habit back with its check-ins and schedule versions. */
  async restore(id: string): Promise<Habit | null> {
    const habit =
      (await this.enqueue(async (db, ctx) => {
        const restored = await restoreHabit(db, ctx, id);
        if (this.db !== db || !restored) return restored;
        this.deleted = this.deleted.filter((h) => h.id !== id);
        this.gen++;
        return restored;
      }, true)) ?? null;
    if (habit) await this.reload();
    return habit;
  }

  /**
   * Run a write after the ones queued before it. db and ctx are captured now: a job that finds
   * them changed (signed out, another account) is skipped. The queue itself never rejects; with
   * `rethrow`, the caller still sees the failure.
   */
  private enqueue<T>(
    job: (db: GritDb, ctx: RecordContext) => Promise<T>,
    rethrow = false,
  ): Promise<T | undefined> {
    const db = this.db;
    const ctx = this.ctx;
    if (!db || !ctx) return Promise.resolve(undefined);
    this.gen++;
    const run = this.writes.then(async () => {
      if (this.db !== db || this.ctx !== ctx) return undefined;
      return job(db, ctx);
    });
    this.writes = run.catch(() => undefined);
    return rethrow ? run : run.catch(() => undefined);
  }
}

export const habits = new HabitsStore();
