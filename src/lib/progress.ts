import { levelAt } from '../core';
import {
  ACHIEVEMENTS,
  achievementProgress,
  type AchievementKey,
  type AchievementProgress,
} from '../core/achievements';
import { openQuestWeeks, openTasksAt, weekQuests, type Quest } from '../core/quests';
import { setLevelPending } from '../db/game';
import { loadProgress, recordProgress, type ProgressData } from '../db/progress';
import { weekStartOf } from '../core';
import { habits } from './habits.svelte';
import { achievementLine, earnedSummary, questLine, questTitle } from './progress-text';
import { ui } from './ui.svelte';

/** What one look at the log newly settled: written once each, so never announced twice. */
export interface Moment {
  quests: { ref: string; title: string; xp: number }[];
  achievements: { key: AchievementKey; title: string }[];
  /** Quest XP paid by this call (achievements give none). */
  xp: number;
}

const EMPTY: Moment = { quests: [], achievements: [], xp: 0 };

const titleOf = (key: AchievementKey) => ACHIEVEMENTS.find((a) => a.key === key)!.title;

/** A week's quests from what was read. */
export function questsFor(data: ProgressData, week: string, today: string, all = false): Quest[] {
  const qs = pickedQuests(data, week, today);
  return all ? qs : qs.filter((q) => !offModule(q));
}

/** A quest that asks for tasks or journal days while that module is switched off (request #215). */
const offModule = (q: Quest): boolean =>
  (!habits.prefs.tasks && q.parts.some((p) => p.kind === 'tasks')) ||
  (!habits.prefs.journal && q.parts.some((p) => p.kind === 'journal'));

function pickedQuests(data: ProgressData, week: string, today: string): Quest[] {
  return weekQuests({
    userId: data.userId,
    week,
    weekStart: data.weekStart,
    today,
    habits: data.habits,
    areas: data.areas,
    ticks: data.ticks,
    journalOn: data.journalOn,
    journalDays: new Set(data.journalDates),
    moodDays: data.moodDays,
    moodOn: true,
    tasksOn: true,
    taskDoneDates: data.taskDates,
    openTasksAtStart: openTasksAt(data.tasks, week),
  });
}

/** Every achievement's standing from what was read. */
export function achievementsFor(data: ProgressData, today: string): AchievementProgress[] {
  return achievementProgress({
    weekStart: data.weekStart,
    today,
    habits: data.habits,
    ticks: data.ticks,
    covered: data.covered,
    linkDates: data.linkDates,
    goalsAchieved: data.goalsAchieved,
    reviewDates: data.reviewDates,
    taskDates: data.taskDates,
    journalDates: data.journalDates,
    tasksOn: true,
    journalOn: data.journalOn,
  });
}

/**
 * Look at the log and write whatever it now earns: an achievement once (`achievement_unlocked`, no
 * XP) and a finished quest of this week or last week's still-open window once (`quest_completed`,
 * its XP). Runs in the write chain. Events are recorded whatever the Game setting says; only what is
 * shown follows it (#173m, #176g).
 */
export async function checkProgress(): Promise<Moment> {
  const out = await habits.enqueue(async (db, ctx) => {
    const data = await loadProgress(db, ctx.userId);
    const today = habits.today;
    const unlocks = achievementsFor(data, today)
      .filter((p) => p.met && p.on && !data.unlocked.has(p.key))
      .map((p) => ({ key: p.key, on: p.on! }));
    const current = weekStartOf(today, data.weekStart);
    const done: Quest[] = [];
    for (const week of openQuestWeeks(today, current, data.weekStart))
      for (const q of questsFor(data, week, today, true))
        if (q.met && !q.ended && !data.finished.has(q.ref)) done.push(q);
    if (unlocks.length === 0 && done.length === 0) return EMPTY;
    const wrote = await recordProgress(
      db,
      ctx,
      today,
      unlocks,
      done.map((q) => q.ref),
    );
    const finished = done.filter((q) => wrote.finished.includes(q.ref));
    // A quest of a module that is off finishes quietly: its XP counts, nothing is said.
    const quests = finished
      .filter((q) => !offModule(q))
      .map((q) => ({ ref: q.ref, title: questTitle(q), xp: q.xp }));
    const moment: Moment = {
      quests,
      achievements: wrote.unlocked.map((key) => ({
        key: key as AchievementKey,
        title: titleOf(key as AchievementKey),
      })),
      xp: quests.reduce((n, q) => n + q.xp, 0),
    };
    if (finished.length)
      habits.xpData = {
        ...habits.xpData,
        questEvents: [
          ...habits.xpData.questEvents,
          ...finished.map((q) => ({ ref_id: q.ref, local_date: today })),
        ],
      };
    return moment;
  });
  return out ?? EMPTY;
}

/**
 * What a tap's own toast gains (#176a): a line per finished quest, then a line for an unlocked
 * achievement, and the quests' XP for the chip. Game Off shows nothing. A tap that earns two or more
 * achievements reads "N achievements earned", with Undo kept and no See (request #204).
 */
export function momentExtras(m: Moment): { lines: string[]; xp: number } {
  // Off hides it, never stops it: recorded and counted in the total (request #206).
  if (!habits.settings.game) return { lines: [], xp: 0 };
  const lines = m.quests.map((q) => questLine(q.title));
  if (m.achievements.length === 1) lines.push(achievementLine(m.achievements[0]!.title));
  else if (m.achievements.length > 1) lines.push(earnedSummary(m.achievements.length));
  return { lines, xp: m.xp };
}

/** The look after a tap: its extras, or nothing when the file or the read fails. */
export async function afterTap(): Promise<{ lines: string[]; xp: number }> {
  try {
    return momentExtras(await checkProgress());
  } catch {
    return { lines: [], xp: 0 };
  }
}

/**
 * A moment with no toast of its own to join (a mood pick, a journal entry, Results, a link): its own
 * toast, the first line as the title, and the quests' XP chip. Several achievements read as one
 * "N achievements earned" with See (#176b).
 */
export async function announce(m: Moment, opener: HTMLElement | null = null): Promise<void> {
  if (!habits.settings.game || !habits.ready) return;
  const lines = m.quests.map((q) => questLine(q.title));
  const many = m.achievements.length > 1;
  if (m.achievements.length === 1) lines.push(achievementLine(m.achievements[0]!.title));
  else if (many) lines.push(earnedSummary(m.achievements.length));
  if (lines.length === 0) return;
  const before = habits.xp.total - m.xp;
  const crosses = m.xp > 0 && levelAt(before + m.xp).level > levelAt(before).level;
  if (crosses)
    await habits.enqueue((db) =>
      setLevelPending(db, levelAt(before + m.xp).level, levelAt(before).level),
    );
  const leveled =
    crosses &&
    (await import('./game-write')
      .then((g) => g.levelUpFor(before, m.xp, opener))
      .catch(() => false));
  if (!habits.ready) return;
  const see = many ? ('/achievements' as const) : undefined;
  const show = leveled ? ui.holdToast.bind(ui) : ui.showToast.bind(ui);
  show(lines[0]!, lines[1] ?? '', undefined, m.xp || undefined, lines.slice(2), see);
}

/** The look after something that has no toast: whatever it settles is announced on its own. */
export async function settle(opener: HTMLElement | null = null): Promise<void> {
  try {
    await announce(await checkProgress(), opener);
  } catch {
    // The next look reads it again.
  }
}
