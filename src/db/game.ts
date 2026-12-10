import {
  settingsId,
  targetOn,
  tickEvents,
  type LocalDate,
  type MoodCheckin,
  type TickDay,
  type HabitGoalLink,
  type HabitSchedule,
} from '../core';
import type { GritDb } from './schema';

const WELCOME_KEY = 'welcome_seen';
export const LEVEL_SEEN_KEY = 'level_seen';
export const LEVEL_PENDING_KEY = 'level_pending';

/** What XP is counted from: everything ever logged, so undoing or unlinking later takes nothing away. */
export interface XpData {
  /** Ticks: 'add' events (an amount habit's: the entry that reached the target). Only habit and day count. */
  ticks: TickDay[];
  schedules: HabitSchedule[];
  links: HabitGoalLink[];
  moodDates: LocalDate[];
  /** Week starts reviewed on a Sunday (`results_viewed` events' `ref_id`). */
  reviews: string[];
  /** `task_completed` events: what task XP is counted from. */
  taskEvents: { ref_id: string; local_date: LocalDate }[];
  /** `journal_entry` events: what journal XP is counted from. */
  journalEvents: { ref_id: string; local_date: LocalDate }[];
  /** `quest_completed` events: what quest XP is counted from. */
  questEvents: { ref_id: string; local_date: LocalDate }[];
}

export interface GameSettings {
  /** The game layer switch (M5): on is Subtle. */
  game: boolean;
  /** Intensity is Full (M14 sets it): the Today quest card shows. Never a switch of its own. */
  full: boolean;
  celebrations: boolean;
  haptics: boolean;
}

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  game: true,
  full: false,
  celebrations: true,
  haptics: true,
};

/** The day's mood: the latest event by stamp. `mood` is null once cleared; the energy stays with it. */
export interface DayMood {
  mood: MoodCheckin['mood'];
  energy: MoodCheckin['energy'];
}

const later = (a: MoodCheckin, b: MoodCheckin) =>
  a.created_hlc > b.created_hlc || (a.created_hlc === b.created_hlc && a.id > b.id);

export function latestMood(events: readonly MoodCheckin[]): DayMood | null {
  let top: MoodCheckin | null = null;
  for (const e of events) if (!e.deleted_at && (!top || later(e, top))) top = e;
  return top && { mood: top.mood, energy: top.energy };
}

export interface GameData {
  xp: XpData;
  /** The account's preferences as stored (`user_settings.prefs`) and its hub name; null with no settings row yet. */
  stored: { prefs: Record<string, unknown>; hubName: string | null } | null;
  settings: GameSettings;
  /** Today's mood and energy as stored; null with no event. */
  mood: DayMood | null;
  /** The latest check-in date Welcome back was last shown for. */
  welcomeSeen: LocalDate | null;
  /** The highest level this device has shown or been seeded with; null until the first full sync. */
  levelSeen: number | null;
  /** The level this device's own tap crossed and has not shown yet, if any. */
  levelPending: number | null;
  /** A sync has gone all the way through on this device, ever. */
  synced: boolean;
  /** Changes with every pull that read every page; null before the first. */
  pulledToken: string | null;
}

/**
 * Everything the game is read from. Habits and goals that are deleted but not yet purged still
 * count: XP drops only when the data itself is purged after its 30 days.
 */
export async function loadGame(db: GritDb, userId: string, today: LocalDate): Promise<GameData> {
  return db.transaction(
    'r',
    [
      db.checkin,
      db.habit,
      db.habit_schedule,
      db.habit_goal_link,
      db.mood_checkin,
      db.activity_event,
      db.user_settings,
      db.meta,
    ],
    async () => {
      const [
        checkins,
        habits,
        schedules,
        links,
        moods,
        reviews,
        taskEvents,
        journalEvents,
        questEvents,
        row,
        seen,
        level,
        synced,
        pulled,
        pending,
      ] = await Promise.all([
        db.checkin.filter((c) => !c.deleted_at).toArray(),
        db.habit.toArray(),
        db.habit_schedule.filter((s) => !s.deleted_at).toArray(),
        db.habit_goal_link.filter((l) => !l.deleted_at).toArray(),
        db.mood_checkin.filter((m) => !m.deleted_at).toArray(),
        db.activity_event
          .where('[kind+ref_id]')
          .between(['results_viewed', ''], ['results_viewed', '\uffff'])
          .toArray(),
        db.activity_event
          .where('[kind+ref_id]')
          .between(['task_completed', ''], ['task_completed', '\uffff'])
          .toArray(),
        db.activity_event
          .where('[kind+ref_id]')
          .between(['journal_entry', ''], ['journal_entry', '\uffff'])
          .toArray(),
        db.activity_event
          .where('[kind+ref_id]')
          .between(['quest_completed', ''], ['quest_completed', '\uffff'])
          .toArray(),
        db.user_settings.get(settingsId(userId)),
        db.meta.get(WELCOME_KEY),
        db.meta.get(LEVEL_SEEN_KEY),
        db.meta.get('last_synced'),
        db.meta.get('last_pulled'),
        db.meta.get(LEVEL_PENDING_KEY),
      ]);
      const live = (
        rows: { ref_id: string; local_date: LocalDate; deleted_at?: string | null }[],
      ) =>
        rows
          .filter((e) => !e.deleted_at)
          .map((e) => ({ ref_id: e.ref_id, local_date: e.local_date }));
      const on = row && !row.deleted_at;
      // An amount habit's day is ticked at the log entry that first reached its target.
      const amount = new Set(habits.filter((h) => h.kind === 'quantity').map((h) => h.id));
      const byHabit = new Map<string, HabitSchedule[]>();
      for (const v of schedules)
        if (!v.deleted_at) byHabit.set(v.habit_id, [...(byHabit.get(v.habit_id) ?? []), v]);
      const adds = tickEvents(
        (id) => amount.has(id),
        (id, date) => targetOn(byHabit.get(id) ?? [], date),
        checkins,
      ).filter((c) => c.action === 'add');
      return {
        stored: on ? { prefs: row.prefs ?? {}, hubName: row.hub_name } : null,
        xp: {
          ticks: adds,
          schedules,
          links,
          moodDates: moods.filter((m) => m.mood !== null).map((m) => m.local_date),
          reviews: reviews.filter((e) => !e.deleted_at).map((e) => e.ref_id),
          taskEvents: live(taskEvents),
          journalEvents: live(journalEvents),
          questEvents: live(questEvents),
        },
        settings: {
          game: !on || row.game_intensity !== 'off',
          full: !!on && row.game_intensity === 'full',
          celebrations: !on || row.celebrations,
          haptics: !on || row.haptics,
        },
        mood: latestMood(moods.filter((m) => m.local_date === today)),
        welcomeSeen: (seen?.value as LocalDate | undefined) ?? null,
        levelSeen: typeof level?.value === 'number' ? level.value : null,
        levelPending: typeof pending?.value === 'number' ? pending.value : null,
        synced: typeof synced?.value === 'string',
        pulledToken: typeof pulled?.value === 'string' ? pulled.value : null,
      };
    },
  );
}

/**
 * Record that Welcome back is being shown for this latest check-in. The answer is whether this
 * call set it: only the tab that did shows it, so two tabs never both greet.
 */
export async function markWelcomeSeen(db: GritDb, last: LocalDate): Promise<boolean> {
  return db.transaction('rw', db.meta, async () => {
    const cur = (await db.meta.get(WELCOME_KEY))?.value;
    // Monotonic: a gap already greeted, or a later one, is never set again.
    if (typeof cur === 'string' && cur >= last) return false;
    await db.meta.put({ key: WELCOME_KEY, value: last });
    return true;
  });
}

/**
 * Raise the device's level high-water mark (it never goes down). The answer is whether this call
 * raised it: the one that did shows the Level-up screen, so two tabs never both show a level.
 */
export async function markLevelSeen(db: GritDb, level: number): Promise<boolean> {
  return db.transaction('rw', db.meta, async () => {
    const cur = (await db.meta.get(LEVEL_SEEN_KEY))?.value;
    const raise = typeof cur !== 'number' || cur < level;
    if (raise) await db.meta.put({ key: LEVEL_SEEN_KEY, value: level });
    return raise;
  });
}

/**
 * A level this device's own tap crossed and has yet to show, written before the screen's file is
 * asked for so a file that fails loses nothing. Skipped when the device has shown it already, and
 * never lowers an earlier, higher one.
 */
export async function setLevelPending(db: GritDb, level: number, from: number): Promise<void> {
  await db.transaction('rw', db.meta, async () => {
    const seen = (await db.meta.get(LEVEL_SEEN_KEY))?.value;
    if (level <= (typeof seen === 'number' ? seen : from)) return;
    const cur = (await db.meta.get(LEVEL_PENDING_KEY))?.value;
    if (typeof cur !== 'number' || cur < level)
      await db.meta.put({ key: LEVEL_PENDING_KEY, value: level });
  });
}

/**
 * The Level-up screen's claim: raise the mark and say what it was (`prev`), or `raised: false` when
 * another tab already showed this level. `giveBackLevel` undoes a claim whose screen never showed.
 */
export async function claimLevel(
  db: GritDb,
  level: number,
): Promise<{ raised: boolean; prev: number | null }> {
  return db.transaction('rw', db.meta, async () => {
    const cur = (await db.meta.get(LEVEL_SEEN_KEY))?.value;
    const prev = typeof cur === 'number' ? cur : null;
    if (prev !== null && prev >= level) return { raised: false, prev };
    await db.meta.put({ key: LEVEL_SEEN_KEY, value: level });
    return { raised: true, prev };
  });
}

export async function giveBackLevel(db: GritDb, level: number, prev: number | null): Promise<void> {
  await db.transaction('rw', db.meta, async () => {
    if ((await db.meta.get(LEVEL_SEEN_KEY))?.value !== level) return;
    // With no earlier mark it goes one below the level, so a pending level stays offerable.
    await db.meta.put({ key: LEVEL_SEEN_KEY, value: prev ?? level - 1 });
  });
}

/** The screen showed: the pending level is done with. */
export async function clearLevelPending(db: GritDb, level: number): Promise<void> {
  await db.transaction('rw', db.meta, async () => {
    const cur = (await db.meta.get(LEVEL_PENDING_KEY))?.value;
    if (typeof cur === 'number' && cur <= level) await db.meta.delete(LEVEL_PENDING_KEY);
  });
}
