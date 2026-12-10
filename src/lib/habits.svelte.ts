import { liveQuery } from 'dexie';
import { setHabitReminder, type ReminderPatch } from '../db/reminders';
import { untrack } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { resultsRange } from '../core/results';
import { areaScore, habitWeekFigure } from '../core/areas';
import {
  coverableDays,
  freezeState,
  isPerfectWeek,
  weeksToJudge,
  type DayHabit,
  type FreezeRow,
} from '../core/freezes';
import { loadAreaData } from '../db/areas';
import { loadFreezeDevice, loadFreezeEvents, type FreezeDevice } from '../db/freezes';
import type { TypedFigure } from '../core/goal-types';
import { parsePrefs, weekRuleOf, type Prefs } from '../core/prefs';
import { msUntilMidnight } from './dates';
import type { IsoWeekday } from '../core/types';
import { readCache, writeCache } from './appearance';
import { archivedOn } from './archived';
import { routeOf } from './route';
import { ui } from './ui.svelte';
import {
  canLogOn,
  computeXp,
  xpToday,
  levelAt,
  levelStart,
  weekEnd,
  xpAtLevel,
  dayState,
  dayTotal,
  effectiveStatus,
  goalMoves,
  isActive,
  isDue,
  linkCovers,
  localDateOf,
  progressOf,
  targetOn,
  taskXpEntries,
  tickEvents,
  visibleTasks,
  type Area,
  type Checkin,
  type Goal,
  type GoalMove,
  type GoalProgress,
  type GoalStatus,
  type Habit,
  type HabitGoalLink,
  type Project,
  type Task,
  type HabitSchedule,
  type WeekRule,
  type LocalDate,
  type RecordContext,
  type TickDay,
  type XpInput,
  type XpTotals,
} from '../core';
import {
  createGoal,
  createProject,
  createTask,
  deleteGoal,
  deleteProject,
  deleteTask,
  undoCapture,
  loadDeletedTasks,
  loadTaskData,
  restoreProject,
  restoreTask,
  setTaskDone,
  updateProject,
  updateTask,
  type ProjectInput,
  type TaskInput,
  deleteHabit,
  DEFAULT_GAME_SETTINGS,
  loadDayCheckins,
  loadGame,
  markLevelSeen,
  markWelcomeSeen,
  type DayMood,
  type GameSettings,
  type XpData,
  loadDeletedGoals,
  loadDeletedHabits,
  loadGoalData,
  restoreGoal,
  setGoalHabits,
  setGoalStatus,
  setHabitGoals,
  unarchiveHabit,
  updateGoal,
  readLastPulled,
  readServerOffset,
  loadHabitData,
  loadRecordContext,
  PULL_REV_KEY,
  readTombstoneSeen,
  restoreHabit,
  setArchived,
  setCheckin,
  type GoalInput,
  type GritDb,
  type HabitInput,
} from '../db';

const dateNow = () => localDateOf(new Date());

const NEW_TYPES = new Set<string>(['amount', 'streak', 'mixed']);

const EMPTY_XP: XpData = {
  ticks: [],
  schedules: [],
  links: [],
  moodDates: [],
  reviews: [],
  taskEvents: [],
  journalEvents: [],
  questEvents: [],
};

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
  /** Live goals, and the links between habits and goals (closed links included: they keep their history). */
  goals = $state<Goal[]>([]);
  links = $state<HabitGoalLink[]>([]);
  /** Check-ins of linked habits from the earliest link on: goal progress is counted from these. */
  goalCheckins = $state<Checkin[]>([]);
  /** Deleted goals inside their 30 days, most recently deleted first. */
  deletedGoals = $state<Goal[]>([]);
  /** Live areas in the order of their rings, and the ones in Recently deleted (M10). */
  areas = $state<Area[]>([]);
  deletedAreas = $state<Area[]>([]);
  /** Every freeze event: the balance and the covered days are derived from them (`freeze`). */
  freezeEvents = $state<FreezeRow[]>([]);
  freezeDevice = $state<FreezeDevice>({ hidden: [], judged: null, reversedSeen: [] });
  /** Every task and project not deleted: `visibleTasks` hides a deleted project's tasks. */
  allTasks = $state<Task[]>([]);
  projects = $state<Project[]>([]);
  /** Deleted tasks and projects, most recently deleted first. */
  deletedTasks = $state<Task[]>([]);
  deletedProjects = $state<Project[]>([]);
  /** The tasks the person sees. */
  tasks = $derived(visibleTasks(this.allTasks, this.projects));
  /** Task ticks in flight, shown as already written. */
  private taskPending = new SvelteMap<string, boolean>();
  /** What XP is counted from (all history): see `xp`. */
  xpData = $state.raw<XpData>(EMPTY_XP);
  /** The game, celebrations and haptics switches. */
  settings = $state<GameSettings>(DEFAULT_GAME_SETTINGS);
  /**
   * The account's preferences (M14): theme, sections, names, modules, week starts. Starts as what
   * this device last saw (`lib/appearance.ts`), so the first screen is already right.
   */
  private cached = readCache();
  prefs = $state.raw<Prefs>(this.cached.prefs);
  /** The stored `prefs` object a change is built on. */
  rawPrefs = $state.raw<Record<string, unknown>>({});
  hubName = $state<string | null>(this.cached.hub);
  /** A sync has gone all the way through on this device at some point (seeds the level mark). */
  synced = $state(false);
  /**
   * A pull that read every page finished since this store opened: Welcome back waits for it,
   * because until then the log may be missing what other devices logged.
   */
  pulled = $state(false);
  /** The latest check-in date Welcome back was last shown for; undefined until read. */
  welcomeSeen = $state<string | null | undefined>(undefined);
  /** Today's mood and energy, as stored; null when none or cleared. */
  mood = $state<DayMood | null>(null);
  /** Ticks in flight, counted as already written so a goal's bar moves with the box. */
  private inflight = $state<Checkin[]>([]);
  /** The habits whose day is an amount (M11): their days are done at the target. */
  private amountIds = $derived(this.habits.filter((h) => h.kind === 'quantity').map((h) => h.id));
  /** Amount habits as ticks (a day done at its target), so everything that reads a day's state treats them like yes/no. */
  asTicks(events: readonly Checkin[]): Checkin[] {
    if (this.amountIds.length === 0) return events as Checkin[];
    return tickEvents(
      (id) => this.amountIds.includes(id),
      (id, date) => targetOn(this.schedulesOf(id), date),
      events,
    );
  }
  /** The last 14 days' check-ins as ticks, an amount logged in flight included. */
  ticks = $derived(
    this.asTicks([
      ...this.checkins,
      ...this.inflight.filter((c) => this.amountIds.includes(c.habit_id)),
    ]),
  );
  /** How far the server's clock is ahead of this device's (ms), as the last sync measured; 0 until one did. */
  serverOffset = $state(0);
  /** When the server last saw each deleted habit's tombstone (`habit:<id>`): days left count from it. */
  deletedSeen = $state<Record<string, string>>({});
  /** The settings row's week-start day, which the dated list in the preferences overrides. */
  weekColumn = $state<IsoWeekday>(1);
  /** Follows the preferences, so a saved change shows at once (the settings row is read once per load). */
  weekStart = $derived<WeekRule>(weekRuleOf(this.weekColumn, this.rawPrefs));
  today = $state<LocalDate>(dateNow());
  /** The day Today is showing: today, or a past day picked in the week strip. */
  selected = $state<LocalDate>(this.today);

  /**
   * The pull token when this store opened: a different one means a pull finished since. Undefined
   * when it couldn't be read, which keeps `pulled` false.
   */
  private pullBaseline: string | null | undefined = undefined;
  /** A pending level for Today to offer: set only by the store's first load, taken once. */
  private pendingLevel: number | null = null;
  /** Whether this tab is on screen (a hidden one doesn't claim Welcome back). */
  visible = $state(true);
  private db: GritDb | null = null;
  /** The open account's database, for screens that read their own tables (the journal). */
  get database(): GritDb | null {
    return this.db;
  }
  private ctx: RecordContext | null = null;
  private userId = '';
  private pending = new SvelteMap<string, { done: boolean; n: number }>();
  /** Every queued write, one after another. Always resolves: a failed write must not stop the next. */
  private writes: Promise<unknown> = Promise.resolve();
  private seq = 0;
  /** Bumped when a write is queued and when one lands, so a read that began earlier is dropped. */
  private gen = 0;
  private reloadSeq = 0;
  /** Settles when `open` has finished (true) or the store closed or failed first (false). */
  private openGate: Promise<boolean> | null = null;
  private settleGate: ((ok: boolean) => void) | null = null;

  async open(db: GritDb, userId: string): Promise<() => void> {
    this.close();
    this.db = db;
    this.userId = userId;
    this.openGate = new Promise<boolean>((r) => (this.settleGate = r));
    const settle = this.settleGate!;
    try {
      return await this.openInner(db, userId);
    } finally {
      settle(this.db === db && this.ready);
    }
  }

  private async openInner(db: GritDb, userId: string): Promise<() => void> {
    // First, before a pull of this session can finish.
    const baseline = await readLastPulled(db).catch(() => undefined);
    if (this.db !== db) return () => {};
    this.pullBaseline = baseline;
    const ctx = await loadRecordContext(db, userId);
    if (this.db !== db) return () => {};
    this.ctx = ctx;
    // A pull that lands while this first read runs must not be taken for the starting value.
    const revBefore = (await db.meta.get(PULL_REV_KEY))?.value;
    await this.reload();
    if (this.db !== db) return () => {};
    this.ready = true;
    this.visible = document.visibilityState !== 'hidden';
    const refresh = () => {
      this.visible = document.visibilityState !== 'hidden';
      if (!this.visible) return;
      this.rollOver();
      // A failed read keeps what is on screen; the next visit tries again.
      this.reload().catch(() => {});
    };
    document.addEventListener('visibilitychange', refresh);
    const timer = setInterval(() => this.rollOver(), 30_000);
    // Also exactly at midnight, so a tap just after it never lands on yesterday.
    let midnight: ReturnType<typeof setTimeout>;
    const arm = () => {
      midnight = setTimeout(() => {
        this.rollOver();
        arm();
      }, msUntilMidnight(Date.now()));
    };
    arm();
    // Sync stores rows pulled from other devices, in this tab or another: show them.
    let first = true;
    // Every pull measures the server's clock again, rows or not.
    const offsetWatch = liveQuery(() => readServerOffset(db)).subscribe({
      next: (ms) => {
        if (this.db === db) this.serverOffset = ms ?? 0;
      },
      error: () => undefined,
    });
    // The first sync that goes through seeds the level mark, and the first pull of this session
    // ends the wait Welcome back keeps.
    const syncedWatch = liveQuery(() =>
      Promise.all([db.meta.get('last_synced'), db.meta.get('last_pulled')]),
    ).subscribe({
      next: ([synced, pulled]) => {
        if (synced && !this.synced) this.reload().catch(() => {});
        // Only the XP behind Welcome back is read again: a pull that changed rows reloads the rest.
        else if (pulled && !this.pulled && this.pulledSince(String(pulled.value)))
          void this.settlePull(db);
      },
      error: () => undefined,
    });
    // Another tab shows Welcome back: this one learns it and stays quiet.
    const welcomeWatch = liveQuery(() => db.meta.get('welcome_seen')).subscribe({
      next: (row) => {
        if (this.db === db && this.welcomeSeen !== undefined)
          this.welcomeSeen = (row?.value as string | undefined) ?? null;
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
      clearTimeout(midnight);
      pulled.unsubscribe();
      syncedWatch.unsubscribe();
      welcomeWatch.unsubscribe();
      offsetWatch.unsubscribe();
    };
  }

  close(): void {
    this.settleGate?.(false);
    this.openGate = null;
    this.settleGate = null;
    // A leftover toast names a habit of the account that is leaving.
    ui.dismissToast();
    this.db = null;
    this.ctx = null;
    this.ready = false;
    this.habits = [];
    this.schedules = [];
    this.checkins = [];
    this.deleted = [];
    this.goals = [];
    this.links = [];
    this.goalCheckins = [];
    this.deletedGoals = [];
    this.areas = [];
    this.deletedAreas = [];
    this.freezeEvents = [];
    this.freezeDevice = { hidden: [], judged: null, reversedSeen: [] };
    this.allTasks = [];
    this.projects = [];
    this.deletedTasks = [];
    this.deletedProjects = [];
    this.taskPending.clear();
    this.xpData = EMPTY_XP;
    this.settings = DEFAULT_GAME_SETTINGS;
    this.mood = null;
    this.welcomeSeen = undefined;
    this.synced = false;
    this.pulled = false;
    this.pullBaseline = undefined;
    this.pendingLevel = null;
    // Untracked: the effect that opens the store must not re-run when the game state changes.
    untrack(() => ui.resetGame());
    this.inflight = [];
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
    this.mood = null;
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
      const [
        data,
        deleted,
        goalData,
        deletedGoals,
        offset,
        seen,
        game,
        taskData,
        deletedTaskData,
        areaData,
        freezes,
        freezeDevice,
      ] = await Promise.all([
        loadHabitData(db, this.userId, this.today),
        loadDeletedHabits(db),
        loadGoalData(db, this.today),
        loadDeletedGoals(db),
        readServerOffset(db),
        readTombstoneSeen(db),
        loadGame(db, this.userId, this.today),
        loadTaskData(db),
        loadDeletedTasks(db),
        loadAreaData(db),
        loadFreezeEvents(db),
        loadFreezeDevice(db),
      ]);
      if (this.db !== db || mine !== this.reloadSeq) return;
      if (gen !== this.gen) continue;
      this.habits = data.habits;
      this.schedules = data.schedules;
      this.checkins = data.checkins;
      this.deleted = deleted;
      this.goals = goalData.goals;
      this.links = goalData.links;
      this.goalCheckins = goalData.checkins;
      this.deletedGoals = deletedGoals;
      this.fetchTyped();
      this.allTasks = taskData.tasks;
      this.projects = taskData.projects;
      this.deletedTasks = deletedTaskData.tasks;
      this.deletedProjects = deletedTaskData.projects;
      this.areas = areaData.areas;
      this.deletedAreas = areaData.deleted;
      this.freezeEvents = freezes;
      this.freezeDevice = freezeDevice;
      this.serverOffset = offset ?? 0;
      this.deletedSeen = seen;
      this.weekColumn = data.weekColumn;
      const firstSync = this.ready && !this.synced && game.synced;
      this.xpData = game.xp;
      this.synced = game.synced;
      // Never lowered: a read begun before the pull landed would otherwise undo what settled it.
      this.pulled = this.pulled || this.pulledSince(game.pulledToken);
      this.settings = game.settings;
      // No settings row yet (a new device before its first pull): keep what this device last saw.
      if (game.stored) {
        this.rawPrefs = game.stored.prefs;
        this.prefs = parsePrefs(game.stored.prefs);
        this.hubName = game.stored.hubName;
        writeCache(game.stored.prefs, game.stored.hubName);
      }
      this.mood = game.mood;
      this.welcomeSeen = game.welcomeSeen;
      // A level this device's own tap crossed whose screen never showed (its file failed to load):
      // offered once, on this first load and only when it opened on Today. A level that only
      // arrived with a pull is never pending.
      if (
        !this.ready &&
        typeof location !== 'undefined' &&
        routeOf(location.pathname) === '/' &&
        game.synced &&
        game.settings.game &&
        game.levelSeen !== null &&
        game.levelPending !== null &&
        game.levelPending > game.levelSeen
      )
        this.pendingLevel = game.levelPending;
      // What a sync brought is not this device's to celebrate: the level it holds is the starting
      // point, and a device that had nothing before it doesn't greet the account's old history.
      if (game.synced && (firstSync || game.levelSeen === null)) {
        const level = levelAt(this.xp.total).level;
        void this.enqueue((d) => markLevelSeen(d, level));
      }
      return;
    }
  }

  /** The level to offer at this open (once); Today asks for it when it first shows. */
  takePendingLevel(): number | null {
    const level = this.pendingLevel;
    this.pendingLevel = null;
    return level;
  }

  /** Resolves once every write queued so far has finished, failed or not. */
  idle(): Promise<unknown> {
    return this.writes;
  }

  /** The state the screen shows: a tap in flight counts as already done. */
  stateOf(habitId: string, date: LocalDate): 'done' | 'not_done' {
    const p = this.pending.get(`${habitId}|${date}`);
    if (p) return p.done ? 'done' : 'not_done';
    return dayState(this.ticks, habitId, date);
  }

  /** An amount habit's total for a day, a log in flight counted as written. */
  amountOf(habitId: string, date: LocalDate): number {
    return dayTotal(
      [...this.checkins, ...this.inflight.filter((c) => c.habit_id === habitId)],
      habitId,
      date,
    );
  }

  /** The target an amount habit asks of a day (null: none). */
  targetOf(habitId: string, date: LocalDate): number | null {
    return targetOn(this.schedulesOf(habitId), date);
  }

  toggle(habitId: string, date: LocalDate): Promise<SetDoneResult> {
    return this.setDone(habitId, date, this.stateOf(habitId, date) !== 'done');
  }

  /** Put a day in a state. Days outside the logging window are refused, never queued. */
  setDone(habitId: string, date: LocalDate, done: boolean): Promise<SetDoneResult> {
    return this.submit(habitId, date, 1, done ? 'add' : 'remove', true, (db, ctx, today) =>
      setCheckin(db, ctx, habitId, date, done, today),
    );
  }

  /**
   * Log an amount for a day (or take some back). The count shows the change at once, from an entry in
   * flight, and the write follows; a failed or refused write goes back to what is stored. Entries are
   * never merged (two offline "+10" logs both count), and an amount habit's tick reaches the XP data
   * only once its day reaches the target.
   */
  logAmount(
    habitId: string,
    date: LocalDate,
    value: number,
    action: Checkin['action'] = 'add',
  ): Promise<SetDoneResult> {
    return this.submit(habitId, date, value, action, false, async (db, ctx, today) => {
      const { logAmount } = await import('../db/amount-log');
      return logAmount(db, ctx, habitId, date, value, action, today);
    });
  }

  private async submit(
    habitId: string,
    date: LocalDate,
    value: number,
    action: Checkin['action'],
    track: boolean,
    write: (db: GritDb, ctx: RecordContext, today: LocalDate) => Promise<Checkin | null>,
  ): Promise<SetDoneResult> {
    if (!this.db || !this.ctx || !canLogOn(date, this.today)) return { ok: true };
    const key = `${habitId}|${date}`;
    const n = ++this.seq;
    const today = this.today;
    if (track) this.pending.set(key, { done: action === 'add', n });
    const pendingEvent: Checkin = {
      id: `pending-${n}`,
      user_id: this.userId,
      habit_id: habitId,
      local_date: date,
      value,
      action,
      created_hlc: '\uffff',
      updated_hlc: '\uffff',
      device_id: '',
      deleted_at: null,
    };
    this.inflight.push(pendingEvent);
    const outcome = await this.enqueue(async (db, ctx): Promise<SetDoneResult> => {
      try {
        let written: Checkin | null = null;
        let failed: SetDoneResult | null = null;
        try {
          written = await write(db, ctx, today);
        } catch (e) {
          // The box goes back to what is stored.
          failed = { ok: false, kind: failureKind(e) };
        }
        if (this.db !== db) return failed ?? { ok: true };
        if (written) {
          this.checkins.push(written);
          this.goalCheckins.push(written);
          const tick = this.amountIds.includes(habitId)
            ? this.asTicks(
                this.checkins.filter((c) => c.habit_id === habitId && c.local_date === date),
              ).find((c) => c.action === 'add')
            : written.action === 'add'
              ? written
              : undefined;
          if (tick)
            this.xpData = {
              ...this.xpData,
              ticks: [
                ...this.xpData.ticks,
                { habit_id: habitId, local_date: date, created_hlc: tick.created_hlc },
              ],
            };
        } else {
          // Refused, or another tab already wrote that state: show what is stored.
          try {
            const stored = await loadDayCheckins(db, habitId, date);
            if (this.db !== db) return failed ?? { ok: true };
            const other = (c: Checkin) => c.habit_id !== habitId || c.local_date !== date;
            this.checkins = [...this.checkins.filter(other), ...stored];
            this.goalCheckins = [...this.goalCheckins.filter(other), ...stored];
          } catch (e) {
            failed ??= { ok: false, kind: failureKind(e) };
          }
        }
        this.gen++;
        return failed ?? { ok: true };
      } finally {
        if (track && this.pending.get(key)?.n === n) this.pending.delete(key);
        this.inflight = this.inflight.filter((c) => c.id !== pendingEvent.id);
      }
    });
    // Skipped because the store closed or the account changed: nothing was written, nothing to say.
    return outcome ?? { ok: true };
  }

  /** The latest day anything was ticked, undone or not: what Welcome back measures its gap from. */
  lastCheckin = $derived.by((): LocalDate | null => {
    let last: LocalDate | null = null;
    for (const t of this.xpData.ticks)
      if (last === null || t.local_date > last) last = t.local_date;
    return last;
  });

  /**
   * Claim Welcome back for the current latest check-in. True only for the call that set it, so one
   * tab of several shows it.
   */
  async markWelcome(): Promise<boolean> {
    const last = this.lastCheckin;
    if (!last) return false;
    this.welcomeSeen = last;
    return (await this.enqueue((db) => markWelcomeSeen(db, last))) === true;
  }

  private pulledSince(token: string | null): boolean {
    return token !== null && this.pullBaseline !== undefined && token !== this.pullBaseline;
  }

  /** The first pull of this session finished: XP is read again, in line with the taps, then Welcome may judge. */
  private async settlePull(db: GritDb): Promise<void> {
    const ok = await this.enqueue(async (d) => {
      const game = await loadGame(d, this.userId, this.today);
      if (this.db === db) this.xpData = game.xp;
      return true;
    });
    if (ok === true && this.db === db) this.pulled = true;
  }

  /** XP counting some extra ticks or mood days too: what a tap is about to earn. */
  private xpOf(
    ticks: TickDay[] = [],
    moodDates: LocalDate[] = [],
    only?: readonly TickDay[],
  ): XpTotals {
    return computeXp(this.xpInput(ticks, moodDates, only));
  }

  private xpInput(
    ticks: TickDay[] = [],
    moodDates: LocalDate[] = [],
    only?: readonly TickDay[],
  ): XpInput {
    const d = this.xpData;
    return {
      ticks: only ?? [
        ...d.ticks,
        ...this.inflight.filter((c) => c.action === 'add' && !this.amountIds.includes(c.habit_id)),
        ...ticks,
      ],
      schedulesOf: (id) => d.schedules.filter((s) => s.habit_id === id),
      links: d.links,
      moodDates: [...d.moodDates, ...moodDates],
      reviews: d.reviews,
      taskEvents: d.taskEvents,
      journalEvents: d.journalEvents,
      questEvents: d.questEvents,
      weekStart: this.weekStart,
      weekStartsDropped: this.prefs.weekStartsDropped,
      today: this.today,
    };
  }

  /**
   * The XP a level screen describes: what the log held when `level` was reached, not what it holds
   * now (a pending level is shown at a later open). The log is replayed in day order up to the event
   * that reached the level's start; a log that has not reached it yet gives the XP so far.
   */
  xpAtLevel(level: number): { totals: XpTotals; endDay: LocalDate } {
    const d = this.xpData;
    const { totals, endDay } = xpAtLevel(
      {
        ticks: d.ticks,
        schedulesOf: (id) => d.schedules.filter((s) => s.habit_id === id),
        links: d.links,
        moodDates: d.moodDates,
        reviews: d.reviews,
        taskEvents: d.taskEvents,
        journalEvents: d.journalEvents,
        questEvents: d.questEvents,
        weekStart: this.weekStart,
        weekStartsDropped: this.prefs.weekStartsDropped,
        today: this.today,
      },
      levelStart(level),
    );
    return { totals, endDay: endDay ?? this.today };
  }

  /** XP so far, counted from everything ever logged plus ticks in flight (never shrinks). */
  xp = $derived.by((): XpTotals => this.xpOf());

  /** XP dated today's local date (the Full level card's "+N today"), whatever day the strip shows. */
  xpToday = $derived.by((): number => xpToday(this.xpInput()));

  /** What ticking this (habit, day) earns now: 0 when the day was counted already. */
  gainOf(tick: TickDay): number {
    return this.xpOf([tick]).total - this.xp.total;
  }

  /** What a mood on `date` earns now. */
  gainOfMood(date: LocalDate): number {
    return this.xpOf([], [date]).total - this.xp.total;
  }

  habit(id: string): Habit | undefined {
    return this.habits.find((h) => h.id === id);
  }

  /** The day the earliest habit still listed began: Results' first week. */
  firstHabitDay = $derived.by((): LocalDate | null => {
    const ids = this.habits.map((h) => h.id);
    let first: LocalDate | null = null;
    for (const s of this.schedules)
      if (ids.includes(s.habit_id) && (first === null || s.effective_from < first))
        first = s.effective_from;
    return first;
  });

  /** The week Results opens on, or null while it has nothing to show. */
  resultsWeek = $derived.by((): LocalDate | null => {
    const range = resultsRange(this.firstHabitDay, this.today, this.weekStart);
    return range ? range.last : null;
  });

  /** It's Sunday and the week ending today hasn't been reviewed (here or on another device). */
  reviewDue = $derived(
    weekEnd(this.today, this.weekStart) === this.today &&
      this.resultsWeek !== null &&
      !this.xpData.reviews.includes(this.resultsWeek),
  );

  /** The balance, the covered days and the reversed spends, derived from the freeze log. */
  freeze = $derived(freezeState(this.freezeEvents));

  /** A live area by id; a deleted one reads as none, so its habits and goals show "no area". */
  area(id: string | null): Area | undefined {
    return id ? this.areas.find((a) => a.id === id) : undefined;
  }

  /** Each area's score this week, in the order of the rings (null: nothing due). */
  rings = $derived.by((): { area: Area; score: number | null }[] => {
    const covered = this.freeze.covered;
    const live = this.habits.filter((h) => !h.archived);
    return this.areas.map((area) => ({
      area,
      score: areaScore(
        live
          .filter((h) => h.area_id === area.id)
          .map((h) =>
            habitWeekFigure(
              this.schedulesOf(h.id),
              this.ticks,
              h.id,
              this.today,
              covered,
              this.weekStart,
              this.today,
            ),
          ),
      ),
    }));
  });

  /** The live habits with their schedules, as the freeze rules read them. */
  private dayHabits = $derived.by((): DayHabit[] =>
    this.habits
      .filter((h) => !h.archived)
      .map((h) => ({ id: h.id, name: h.name, schedules: this.schedulesOf(h.id) })),
  );

  /** The days a freeze could cover now, latest first. */
  coverable = $derived(
    coverableDays(
      this.today,
      this.dayHabits,
      this.ticks,
      this.freeze.covered,
      this.freezeDevice.hidden,
    ),
  );

  /** The habits due on `date`, for the freeze sheet's "won't ask it of ...". */
  dueOn(date: LocalDate): DayHabit[] {
    return this.dayHabits.filter((h) => isDue(h.schedules, date));
  }

  /** Reversed spends this device hasn't shown the banner for. */
  reversedUnseen = $derived(
    this.freeze.reversed.filter((r) => !this.freezeDevice.reversedSeen.includes(r.id)),
  );

  /**
   * A freeze for last week when it was perfect (every habit asked that week hit its target, covered
   * days not asked): announced once per device. The write and its toast are in `area-write`.
   */
  async judgeFreeze(): Promise<void> {
    if (!this.ready) return;
    const covered = this.freeze.covered;
    // Each week that closed in the last 7 days, oldest first: a one-day week after a change of week
    // start closes the day after the one before it, which would never be judged on its own day.
    for (const week of weeksToJudge(this.today, this.weekStart)) {
      if (this.freezeDevice.judged !== null && week <= this.freezeDevice.judged) continue;
      const figures = this.habits
        .filter((h) => {
          const on = archivedOn(h);
          return !(h.archived && on !== null && week > on);
        })
        .map((h) =>
          habitWeekFigure(
            this.schedulesOf(h.id),
            this.ticks,
            h.id,
            week,
            covered,
            this.weekStart,
            this.today,
          ),
        );
      if (!isPerfectWeek(figures)) continue;
      const m = await import('./area-write');
      await m.earnFreeze(week);
    }
  }

  task(id: string): Task | undefined {
    return this.tasks.find((t) => t.id === id);
  }

  /** A task deleted inside its 30 days (it has a row in Recently deleted). */
  deletedTask(id: string): Task | undefined {
    return this.deletedTasks.find((t) => t.id === id);
  }

  deletedProject(id: string): Project | undefined {
    return this.deletedProjects.find((p) => p.id === id);
  }

  project(id: string): Project | undefined {
    return this.projects.find((p) => p.id === id);
  }

  /** Capture to the Inbox (or a project). Rejects when the write fails or the store closed. */
  async capture(input: TaskInput): Promise<Task> {
    const task = await this.enqueue((db, ctx) => createTask(db, ctx, input), true);
    if (!task) throw new Error('store closed');
    if (this.db) this.allTasks = [...this.allTasks, task];
    this.gen++;
    return task;
  }

  /** Save the editor's fields. */
  async saveTask(id: string, input: TaskInput): Promise<Task | null> {
    const task = await this.enqueue(async (db, ctx) => {
      const saved = await updateTask(db, ctx, id, input);
      if (saved && this.db === db) {
        if (this.allTasks.some((t) => t.id === id)) {
          this.allTasks = this.allTasks.map((t) => (t.id === id ? saved : t));
          this.gen++;
        } else await this.reloadTasks(db);
      }
      return saved;
    }, true);
    return task ?? null;
  }

  /** Tombstone a task (and an undone capture). */
  async deleteTask(id: string): Promise<Task | null> {
    const gone = await this.enqueue(async (db, ctx) => {
      const deleted = await deleteTask(db, ctx, id);
      if (deleted && this.db === db) await this.reloadTasks(db);
      return deleted;
    }, true);
    return gone ?? null;
  }

  /** The Undo tap on a capture: deleted, and not listed in Recently deleted. */
  async undoCapture(id: string): Promise<Task | null> {
    const gone = await this.enqueue(async (db, ctx) => {
      const deleted = await undoCapture(db, ctx, id);
      if (deleted && this.db === db) await this.reloadTasks(db);
      return deleted;
    }, true);
    return gone ?? null;
  }

  async restoreTask(id: string): Promise<Task | null> {
    const back = await this.enqueue(async (db, ctx) => {
      const task = await restoreTask(db, ctx, id);
      if (this.db === db) await this.reloadTasks(db);
      return task;
    }, true);
    return back ?? null;
  }

  async createProject(input: ProjectInput): Promise<Project> {
    const project = await this.enqueue(async (db, ctx) => {
      const made = await createProject(db, ctx, input);
      if (this.db === db) await this.reloadTasks(db);
      return made;
    }, true);
    if (!project) throw new Error('store closed');
    return project;
  }

  async updateProject(id: string, input: ProjectInput): Promise<Project | null> {
    const project = await this.enqueue(async (db, ctx) => {
      const saved = await updateProject(db, ctx, id, input);
      if (this.db === db) await this.reloadTasks(db);
      return saved;
    }, true);
    return project ?? null;
  }

  async deleteProject(id: string): Promise<Project | null> {
    const gone = await this.enqueue(async (db, ctx) => {
      const project = await deleteProject(db, ctx, id);
      if (this.db === db) await this.reloadTasks(db);
      return project;
    }, true);
    return gone ?? null;
  }

  async restoreProject(id: string): Promise<Project | null> {
    const back = await this.enqueue(async (db, ctx) => {
      const project = await restoreProject(db, ctx, id);
      if (this.db === db) await this.reloadTasks(db);
      return project;
    }, true);
    return back ?? null;
  }

  /** Read tasks and projects again after a write of theirs. Runs inside the write chain. */
  private async reloadTasks(db: GritDb): Promise<void> {
    const [data, deleted] = await Promise.all([loadTaskData(db), loadDeletedTasks(db)]);
    if (this.db !== db) return;
    this.allTasks = data.tasks;
    this.projects = data.projects;
    this.deletedTasks = deleted.tasks;
    this.deletedProjects = deleted.projects;
    this.gen++;
  }

  /** Whether a task shows as done: a tick in flight counts as written. */
  taskDone(task: Task): boolean {
    return this.taskPending.get(task.id) ?? task.status === 'done';
  }

  /** What ticking this task earns now: 0 when it was ever completed (its event is never removed). */
  taskGain(task: Task): number {
    const paid = taskXpEntries(this.xpData.taskEvents).some((e) => e.id === task.id);
    return paid ? 0 : task.priority === 'high' ? 10 : 5;
  }

  /** Tick a task or open it again. */
  async setTaskDone(id: string, done: boolean): Promise<SetDoneResult> {
    if (!this.db) return { ok: true };
    this.taskPending.set(id, done);
    try {
      const failed = await this.enqueue(async (db, ctx): Promise<SetDoneResult> => {
        try {
          const task = await setTaskDone(db, ctx, id, done, this.today);
          if (this.db !== db) return { ok: true };
          if (task) this.allTasks = this.allTasks.map((t) => (t.id === id ? task : t));
          this.gen++;
          await this.refreshXp(db);
          return { ok: true };
        } catch (e) {
          return { ok: false, kind: failureKind(e) };
        }
      });
      return failed ?? { ok: true };
    } finally {
      this.taskPending.delete(id);
    }
  }

  schedulesOf(habitId: string): HabitSchedule[] {
    return this.schedules.filter((s) => s.habit_id === habitId);
  }

  async create(input: HabitInput, goalIds: readonly string[] = []): Promise<void> {
    await this.enqueue(async (db, ctx) => {
      const { createHabit } = await import('../db/habit-write');
      const { habit, schedule } = await createHabit(db, ctx, input, this.today);
      if (this.db !== db) return;
      this.habits = [...this.habits, habit];
      this.schedules = [...this.schedules, schedule];
      this.gen++;
      if (goalIds.length) {
        await setHabitGoals(db, ctx, habit.id, goalIds, this.today);
        if (this.db === db) await this.reloadGoals(db);
      }
    }, true);
  }

  async update(id: string, input: HabitInput): Promise<void> {
    await this.enqueue(async (db, ctx) => {
      const { updateHabit } = await import('../db/habit-write');
      const res = await updateHabit(db, ctx, id, input, this.today);
      if (!res || this.db !== db) return;
      this.habits = this.habits.map((h) => (h.id === id ? res.habit : h));
      if (res.schedule) this.schedules = [...this.schedules, res.schedule];
      this.gen++;
    }, true);
  }

  /**
   * A habit's reminder switch or time (Reminders screen). The screen shows the change at once and
   * it goes back if the write fails, unless a later change has replaced it.
   */
  async setReminder(id: string, patch: ReminderPatch): Promise<SetDoneResult> {
    const before = this.habits.find((h) => h.id === id);
    if (!before) return { ok: false, kind: 'other' };
    const apply = (changes: ReminderPatch) =>
      (this.habits = this.habits.map((h) => (h.id === id ? { ...h, ...changes } : h)));
    apply(patch);
    let failed: SetDoneResult | null = null;
    let ran = false;
    await this.enqueue(async (db, ctx) => {
      ran = true;
      try {
        const res = await setHabitReminder(db, ctx, id, patch);
        if (this.db !== db) return;
        if (res) this.habits = this.habits.map((h) => (h.id === id ? res : h));
        else failed = { ok: false, kind: 'other' };
      } catch (e) {
        failed = { ok: false, kind: failureKind(e) };
      }
    });
    if (!ran) failed = { ok: false, kind: 'other' };
    if (failed) {
      // Only what this call changed goes back: a later change to the same habit stays.
      const now = this.habits.find((h) => h.id === id);
      const back: ReminderPatch = {};
      for (const k of Object.keys(patch) as (keyof ReminderPatch)[])
        if (now && now[k] === patch[k]) Object.assign(back, { [k]: before[k] });
      apply(back);
    }
    return failed ?? { ok: true };
  }

  /** Unarchive with edits: the edits, a schedule version from today, the links and the return, in one write. */
  async unarchive(
    id: string,
    input: HabitInput,
    goalIds: readonly string[],
  ): Promise<Habit | null> {
    return (
      (await this.enqueue(async (db, ctx) => {
        const res = await unarchiveHabit(db, ctx, id, input, goalIds, this.today);
        if (!res || this.db !== db) return null;
        this.habits = this.habits.map((h) => (h.id === id ? res.habit : h));
        if (res.schedule) this.schedules = [...this.schedules, res.schedule];
        await this.reloadGoals(db);
        this.gen++;
        return res.habit;
      }, true)) ?? null
    );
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

  /** Every goal's moves and progress, derived from what is stored plus ticks in flight. */
  private moves = $derived.by(() => {
    const events = this.asTicks([...this.goalCheckins, ...this.inflight]);
    const out: Record<string, GoalMove[]> = {};
    const ctx = {
      today: this.today,
      weekStart: this.weekStart,
      schedulesOf: (id: string) => this.schedulesOf(id),
      events,
    };
    for (const g of this.goals)
      out[g.id] = NEW_TYPES.has(g.type) ? [] : goalMoves(g, this.links, ctx);
    return out;
  });

  goal(id: string): Goal | undefined {
    return this.goals.find((g) => g.id === id);
  }

  movesOf(goalId: string): GoalMove[] {
    return this.moves[goalId] ?? [];
  }

  progressOf(goal: Goal): GoalProgress {
    if (NEW_TYPES.has(goal.type)) return this.typed[goal.id]?.progress ?? progressOf(goal, []);
    return progressOf(goal, this.movesOf(goal.id));
  }

  /**
   * Amount, Run and Mixed goals (M11) are read by `core/goal-types`, fetched only when a goal of those
   * types exists so Today carries none of it otherwise. Until it lands they read as 0.
   */
  private typedLib = $state.raw<typeof import('../core/goal-types') | null>(null);
  private fetchTyped(): void {
    if (this.typedLib || !this.goals.some((g) => NEW_TYPES.has(g.type))) return;
    void import('../core/goal-types').then(
      (m) => {
        if (this.db) this.typedLib = m;
      },
      () => {},
    );
  }

  /** The amount, run and mixed figures of every such goal, from what is stored plus entries in flight. */
  typed = $derived.by((): Record<string, TypedFigure> => {
    const lib = this.typedLib;
    if (!lib) return {};
    const raw = [...this.goalCheckins, ...this.inflight];
    return lib.typedFigures({
      goals: this.goals,
      links: this.links,
      habits: this.habits,
      schedulesOf: (id) => this.schedulesOf(id),
      raw,
      ticks: this.asTicks(raw),
      covered: this.freeze.covered,
      today: this.today,
      projects: this.projects,
      deletedProjects: this.deletedProjects,
      tasks: this.allTasks,
    });
  });

  /** The count as a goal line reads it: "620/1,000 min", "12/30 days", "44%"; null for Total and Consistency. */
  lineOf(goal: Goal): string | null {
    return NEW_TYPES.has(goal.type) ? (this.typed[goal.id]?.text ?? '') : null;
  }

  statusOf(goal: Goal): GoalStatus {
    return effectiveStatus(goal, this.progressOf(goal).count, this.today);
  }

  /** Open goals, newest first: what a habit can be linked to. */
  get activeGoals(): Goal[] {
    return this.goals.filter(isActive).sort((a, b) => (a.created_hlc < b.created_hlc ? 1 : -1));
  }

  /** Links of a habit that count today, for open goals: the goal lines on its row and in its editor. */
  goalsOfHabit(
    habitId: string,
    date: string = this.today,
  ): { goal: Goal; link: HabitGoalLink; progress: GoalProgress }[] {
    return this.links
      .filter((l) => l.habit_id === habitId && linkCovers(l, date))
      .flatMap((link) => {
        const goal = this.goal(link.goal_id);
        return goal && isActive(goal) ? [{ goal, link, progress: this.progressOf(goal) }] : [];
      })
      .sort((a, b) => (a.link.created_hlc < b.link.created_hlc ? -1 : 1))
      .filter((entry, i, all) => all.findIndex((e) => e.goal.id === entry.goal.id) === i);
  }

  /** Habits feeding a goal today. */
  habitsOfGoal(goalId: string): Habit[] {
    const ids = this.links
      .filter((l) => l.goal_id === goalId && linkCovers(l, this.today))
      .map((l) => l.habit_id);
    return this.habits.filter((h) => ids.includes(h.id));
  }

  async createGoal(input: GoalInput, habitIds: readonly string[]): Promise<Goal | null> {
    return (
      (await this.enqueue(async (db, ctx) => {
        const { goal } = await createGoal(db, ctx, input, habitIds, this.today);
        if (this.db !== db) return goal;
        await this.reloadGoals(db);
        return goal;
      }, true)) ?? null
    );
  }

  async updateGoal(id: string, input: GoalInput, habitIds: readonly string[]): Promise<void> {
    await this.enqueue(async (db, ctx) => {
      await updateGoal(db, ctx, id, input);
      await setGoalHabits(db, ctx, id, habitIds, this.today);
      if (this.db === db) await this.reloadGoals(db);
    }, true);
  }

  /** Make a goal's habits exactly `habitIds` (from today on). */
  async setGoalHabits(goalId: string, habitIds: readonly string[]): Promise<void> {
    await this.enqueue(async (db, ctx) => {
      await setGoalHabits(db, ctx, goalId, habitIds, this.today);
      if (this.db === db) await this.reloadGoals(db);
    }, true);
  }

  /** Make a habit's goals exactly `goalIds` (from today on). */
  async setHabitGoals(habitId: string, goalIds: readonly string[]): Promise<void> {
    await this.enqueue(async (db, ctx) => {
      await setHabitGoals(db, ctx, habitId, goalIds, this.today);
      if (this.db === db) await this.reloadGoals(db);
    }, true);
  }

  async setGoalStatus(
    id: string,
    status: Extract<GoalStatus, 'achieved' | 'dropped' | 'in_progress'>,
  ): Promise<Goal | null> {
    return (
      (await this.enqueue(async (db, ctx) => {
        const goal = await setGoalStatus(db, ctx, id, status, this.today);
        if (this.db === db) await this.reloadGoals(db);
        return goal;
      }, true)) ?? null
    );
  }

  async deleteGoal(id: string): Promise<Goal | null> {
    return (
      (await this.enqueue(async (db, ctx) => {
        const goal = await deleteGoal(db, ctx, id);
        if (this.db === db) await this.reloadGoals(db);
        return goal;
      }, true)) ?? null
    );
  }

  async restoreGoal(id: string): Promise<Goal | null> {
    return (
      (await this.enqueue(async (db, ctx) => {
        const goal = await restoreGoal(db, ctx, id);
        if (this.db === db) await this.reloadGoals(db);
        return goal;
      }, true)) ?? null
    );
  }

  /** Read goals and links again after a write of theirs. Runs inside the write chain. */
  private async reloadGoals(db: GritDb): Promise<void> {
    const [data, deleted] = await Promise.all([loadGoalData(db, this.today), loadDeletedGoals(db)]);
    if (this.db !== db) return;
    this.goals = data.goals;
    this.links = data.links;
    this.goalCheckins = data.checkins;
    this.deletedGoals = deleted;
    this.fetchTyped();
    this.gen++;
  }

  private async refreshXp(db: GritDb): Promise<void> {
    try {
      const game = await loadGame(db, this.userId, this.today);
      if (this.db === db) this.xpData = game.xp;
    } catch {
      // The next load reads it again.
    }
  }

  /**
   * Run a write after the ones queued before it. db and ctx are captured now: a job that finds
   * them changed (signed out, another account) is skipped. The queue itself never rejects; with
   * `rethrow`, the caller still sees the failure.
   */
  enqueue<T>(
    job: (db: GritDb, ctx: RecordContext) => Promise<T>,
    rethrow = false,
  ): Promise<T | undefined> {
    const db = this.db;
    const ctx = this.ctx;
    if (!db || !ctx) {
      // Not open yet: wait for it, in the order asked. A store that closes or fails to open first
      // fails the write; it is never taken for a saved one.
      const gate = this.openGate;
      const skipped = () => (rethrow ? Promise.reject(new Error('store closed')) : undefined);
      if (!gate) return Promise.resolve(skipped());
      return gate.then((ok) => (ok ? this.enqueue(job, rethrow) : skipped()));
    }
    this.gen++;
    const run = this.writes.then(async () => {
      if (this.db !== db || this.ctx !== ctx) {
        if (rethrow) throw new Error('store closed');
        return undefined;
      }
      const result = await job(db, ctx);
      // A structural write (schedule, link, habit) changes what XP is counted from.
      if (rethrow) await this.refreshXp(db);
      return result;
    });
    this.writes = run.catch(() => undefined);
    return rethrow ? run : run.catch(() => undefined);
  }
}

export const habits = new HabitsStore();
