import {
  settingsId,
  type LocalDate,
  type MoodCheckin,
  type TickDay,
  type HabitGoalLink,
  type HabitSchedule,
} from '../core';
import type { GritDb } from './schema';

const WELCOME_KEY = 'welcome_seen';

/** What XP is counted from: everything ever logged, so undoing or unlinking later takes nothing away. */
export interface XpData {
  /** Check-in 'add' events: only their habit and day count. */
  ticks: TickDay[];
  schedules: HabitSchedule[];
  links: HabitGoalLink[];
  moodDates: LocalDate[];
}

export interface GameSettings {
  /** The game layer switch (M5): on is Subtle. */
  game: boolean;
  celebrations: boolean;
  haptics: boolean;
}

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  game: true,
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
  settings: GameSettings;
  /** Today's mood and energy as stored; null with no event. */
  mood: DayMood | null;
  /** The latest check-in date Welcome back was last shown for. */
  welcomeSeen: LocalDate | null;
}

/**
 * Everything the game is read from. Habits and goals that are deleted but not yet purged still
 * count: XP drops only when the data itself is purged after its 30 days.
 */
export async function loadGame(db: GritDb, userId: string, today: LocalDate): Promise<GameData> {
  return db.transaction(
    'r',
    [db.checkin, db.habit_schedule, db.habit_goal_link, db.mood_checkin, db.user_settings, db.meta],
    async () => {
      const [adds, schedules, links, moods, row, seen] = await Promise.all([
        db.checkin.filter((c) => c.action === 'add' && !c.deleted_at).toArray(),
        db.habit_schedule.filter((s) => !s.deleted_at).toArray(),
        db.habit_goal_link.filter((l) => !l.deleted_at).toArray(),
        db.mood_checkin.filter((m) => !m.deleted_at).toArray(),
        db.user_settings.get(settingsId(userId)),
        db.meta.get(WELCOME_KEY),
      ]);
      const on = row && !row.deleted_at;
      return {
        xp: {
          ticks: adds,
          schedules,
          links,
          moodDates: moods.filter((m) => m.mood !== null).map((m) => m.local_date),
        },
        settings: {
          game: !on || row.game_intensity !== 'off',
          celebrations: !on || row.celebrations,
          haptics: !on || row.haptics,
        },
        mood: latestMood(moods.filter((m) => m.local_date === today)),
        welcomeSeen: (seen?.value as LocalDate | undefined) ?? null,
      };
    },
  );
}

export async function markWelcomeSeen(db: GritDb, last: LocalDate): Promise<void> {
  await db.meta.put({ key: WELCOME_KEY, value: last });
}
