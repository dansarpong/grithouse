import { SvelteMap } from 'svelte/reactivity';
import {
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
  loadHabitData,
  loadRecordContext,
  setArchived,
  setCheckin,
  updateHabit,
  type GritDb,
  type HabitInput,
} from '../db';

/**
 * Today's habits, schedules and recent check-ins, held in memory and written through to IndexedDB.
 * A tap changes what the screen shows at once (from `pending`) and the write follows, so the UI
 * never waits on the database.
 */
class HabitsStore {
  ready = $state(false);
  habits = $state<Habit[]>([]);
  schedules = $state<HabitSchedule[]>([]);
  checkins = $state<Checkin[]>([]);
  weekStart = $state<IsoWeekday>(1);
  today = $state<LocalDate>(localDateOf(new Date()));
  /** The day Today is showing: today, or a past day picked in the week strip. */
  selected = $state<LocalDate>(this.today);

  private db: GritDb | null = null;
  private ctx: RecordContext | null = null;
  private userId = '';
  private pending = new SvelteMap<string, { done: boolean; n: number }>();
  private writes: Promise<unknown> = Promise.resolve();
  private seq = 0;

  async open(db: GritDb, userId: string): Promise<() => void> {
    this.close();
    this.db = db;
    this.userId = userId;
    const ctx = await loadRecordContext(db, userId);
    if (this.db !== db) return () => {};
    this.ctx = ctx;
    await this.reload();
    if (this.db !== db) return () => {};
    this.ready = true;
    const refresh = () => {
      if (document.visibilityState === 'hidden') return;
      this.rollOver();
      void this.reload();
    };
    document.addEventListener('visibilitychange', refresh);
    const timer = setInterval(() => this.rollOver(), 30_000);
    return () => {
      document.removeEventListener('visibilitychange', refresh);
      clearInterval(timer);
    };
  }

  close(): void {
    this.db = null;
    this.ctx = null;
    this.ready = false;
    this.habits = [];
    this.schedules = [];
    this.checkins = [];
    this.pending.clear();
  }

  /** Past midnight: today moves on, and a view that was on today follows it. */
  rollOver(): void {
    const now = localDateOf(new Date());
    if (now === this.today) return;
    if (this.selected === this.today) this.selected = now;
    this.today = now;
  }

  async reload(): Promise<void> {
    const db = this.db;
    if (!db) return;
    await this.writes;
    const data = await loadHabitData(db, this.userId, this.today);
    if (this.db !== db) return;
    this.habits = data.habits;
    this.schedules = data.schedules;
    this.checkins = data.checkins;
    this.weekStart = data.weekStart;
  }

  /** The state the screen shows: a tap in flight counts as already done. */
  stateOf(habitId: string, date: LocalDate): 'done' | 'not_done' {
    const p = this.pending.get(`${habitId}|${date}`);
    if (p) return p.done ? 'done' : 'not_done';
    return dayState(this.checkins, habitId, date);
  }

  toggle(habitId: string, date: LocalDate): void {
    const key = `${habitId}|${date}`;
    const done = this.stateOf(habitId, date) !== 'done';
    const n = ++this.seq;
    this.pending.set(key, { done, n });
    this.writes = this.writes.then(async () => {
      const db = this.db;
      const ctx = this.ctx;
      try {
        if (!db || !ctx) return;
        const event = await setCheckin(db, ctx, habitId, date, done);
        if (event && this.db === db) this.checkins.push(event);
      } finally {
        if (this.pending.get(key)?.n === n) this.pending.delete(key);
      }
    });
  }

  habit(id: string): Habit | undefined {
    return this.habits.find((h) => h.id === id);
  }

  schedulesOf(habitId: string): HabitSchedule[] {
    return this.schedules.filter((s) => s.habit_id === habitId);
  }

  async create(input: HabitInput): Promise<void> {
    if (!this.db || !this.ctx) return;
    await this.writes;
    const { habit, schedule } = await createHabit(this.db, this.ctx, input, this.today);
    this.habits = [...this.habits, habit];
    this.schedules = [...this.schedules, schedule];
  }

  async update(id: string, input: HabitInput): Promise<void> {
    if (!this.db || !this.ctx) return;
    await this.writes;
    const res = await updateHabit(this.db, this.ctx, id, input, this.today);
    if (!res) return;
    this.habits = this.habits.map((h) => (h.id === id ? res.habit : h));
    if (res.schedule) this.schedules = [...this.schedules, res.schedule];
  }

  async archive(id: string): Promise<void> {
    if (!this.db || !this.ctx) return;
    await this.writes;
    const habit = await setArchived(this.db, this.ctx, id, true);
    if (habit) this.habits = this.habits.map((h) => (h.id === id ? habit : h));
  }
}

export const habits = new HabitsStore();
