import type { LocalDate } from '../core';
import {
  ACHIEVEMENTS,
  isListed,
  type AchievementKey,
  type AchievementProgress,
} from '../core/achievements';
import type { Route } from './route';
import { closestLine, earnedDate, earnedDay, earnedLong, progressLine } from './progress-text';

export interface TileInput {
  progress: readonly AchievementProgress[];
  /** Unlocks stored, with the day each was earned. */
  unlocked: ReadonlyMap<string, LocalDate>;
  habits: readonly { id: string; name: string; deletedOn: LocalDate | null }[];
  /** A live goal's name, or null when it's gone. */
  goalName: (id: string) => string | null;
  tasksOn: boolean;
  journalOn: boolean;
  today: LocalDate;
  /** Earned tiles that show "New": not shown on this device yet, and earned in the last 7 days (#208). */
  fresh: ReadonlySet<string>;
}

export interface Tile {
  key: AchievementKey;
  title: string;
  earned: boolean;
  isNew: boolean;
  /** The tile's second line: the date (with what earned it), or the progress. */
  line: string;
  /** Progress bar fill for a tile not yet earned, 0 to 100. */
  pct: number;
  label: string;
  detail: { title: string; lines: string[]; link: { label: string; to: Route } | null };
}

/**
 * The achievements page's tiles (P2-AchievementStates): earned first, newest first, then the rest
 * with the highest share done first, ties in catalogue order. A tile of a module that is off and not
 * earned is left out, and so is its count.
 */
export function achievementTiles(i: TileInput): Tile[] {
  const rows = ACHIEVEMENTS.map((def, order) => {
    const p = i.progress.find((x) => x.key === def.key)!;
    const stored = i.unlocked.get(def.key);
    const on = stored ?? (p.met ? p.on : null);
    return { def, p, on, order };
  }).filter((r) => isListed(r.def, i, r.on !== null));
  const earned = rows
    .filter((r) => r.on !== null)
    .sort((a, b) => (a.on! < b.on! ? 1 : a.on! > b.on! ? -1 : a.order - b.order));
  const rest = rows
    .filter((r) => r.on === null)
    .sort((a, b) => b.p.now / b.p.of - a.p.now / a.p.of || a.order - b.order);
  return [...earned, ...rest].map(({ def, p, on }): Tile => {
    const habit = p.habitId ? i.habits.find((h) => h.id === p.habitId) : undefined;
    const liveHabit = habit && !habit.deletedOn ? habit : undefined;
    const goal = p.goalId ? i.goalName(p.goalId) : null;
    if (on !== null) {
      const sub = p.met ? (def.perHabit ? (liveHabit?.name ?? null) : goal) : null;
      const gone = p.met && ((def.perHabit && !liveHabit) || (def.key === 'goal-1' && !goal));
      const by =
        sub !== null
          ? ` by ${sub}`
          : gone && (def.perHabit ? p.habitId !== null : p.goalId !== null)
            ? ` by a ${def.perHabit ? 'habit' : 'goal'} since deleted`
            : '';
      const link: Tile['detail']['link'] = liveHabit
        ? { label: `Open ${liveHabit.name}`, to: `/habits/${liveHabit.id}` }
        : goal && p.goalId
          ? { label: `Open ${goal}`, to: `/goals/${p.goalId}` }
          : null;
      return {
        key: def.key,
        title: def.title,
        earned: true,
        isNew: i.fresh.has(def.key),
        line: `${sub ? `${sub} · ` : ''}${earnedDate(on, i.today)}`,
        pct: 100,
        label: `${def.title}, earned ${earnedLong(on, i.today)}`,
        detail: {
          title: def.title,
          lines: [def.line, `Earned ${earnedDay(on, i.today)}${by}.`],
          link,
        },
      };
    }
    const progress = progressLine(def, p, def.perHabit ? (liveHabit?.name ?? null) : null);
    return {
      key: def.key,
      title: def.title,
      earned: false,
      isNew: false,
      line: progress,
      pct: Math.round((p.now / p.of) * 100),
      label: `${def.title}, not yet${p.now > 0 ? `, ${p.now} of ${def.of}` : ''}`,
      detail: {
        title: def.title,
        lines:
          def.perHabit && liveHabit && p.now > 0
            ? [def.line, closestLine(liveHabit.name, p.now, def.of)]
            : def.perHabit
              ? [def.line]
              : [def.line, `${p.now} of ${def.of} so far.`],
        link: null,
      },
    };
  });
}
