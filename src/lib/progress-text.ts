import { addDays, type LocalDate } from '../core';
import type { AchievementDef, AchievementProgress } from '../core/achievements';
import type { Quest, QuestPart } from '../core/quests';
import { fromLocalDate, weekdayName } from './dates';
import { fmt } from './num';

const month = (d: Date) => d.toLocaleDateString('en-GB', { month: 'short' });
const withYear = (date: LocalDate, today: LocalDate, text: string) =>
  date.slice(0, 4) === today.slice(0, 4) ? text : `${text} ${date.slice(0, 4)}`;

/** "6 Dec" ("6 Dec 2025" in an earlier year): a tile's date. */
export function earnedDate(date: LocalDate, today: LocalDate): string {
  const d = fromLocalDate(date);
  return withYear(date, today, `${d.getDate()} ${month(d)}`);
}

/** "Sun 6 Dec": the detail sheet's date. */
export function earnedDay(date: LocalDate, today: LocalDate): string {
  const d = fromLocalDate(date);
  const wd = d.toLocaleDateString('en-GB', { weekday: 'short' });
  return withYear(date, today, `${wd} ${d.getDate()} ${month(d)}`);
}

/** "6 December": a tile's accessible name. */
export function earnedLong(date: LocalDate, today: LocalDate): string {
  const d = fromLocalDate(date);
  return withYear(
    date,
    today,
    `${d.getDate()} ${d.toLocaleDateString('en-GB', { month: 'long' })}`,
  );
}

/** "7–13 Dec", "30 Nov – 6 Dec", "13 Dec" for a one-day week: a week of quests, never a week number. */
export function questWeekLabel(week: LocalDate, length = 7): string {
  const a = fromLocalDate(week);
  const b = fromLocalDate(addDays(week, length - 1));
  if (length <= 1) return `${a.getDate()} ${month(a)}`;
  return a.getMonth() === b.getMonth()
    ? `${a.getDate()}–${b.getDate()} ${month(b)}`
    : `${a.getDate()} ${month(a)} – ${b.getDate()} ${month(b)}`;
}

/** "7–13 Dec · ends Sunday"; a one-day week reads "13 Dec · ends today" (#242). */
export function questKicker(week: LocalDate, length = 7): string {
  return `${questWeekLabel(week, length)} · ends ${length <= 1 ? 'today' : weekdayName(addDays(week, length - 1))}`;
}

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

/** The quest's title: a plain sentence (never a multiplication sign or an arrow). */
export function questTitle(
  q: Pick<Quest, 'key' | 'habitName' | 'areaName' | 'habitDays' | 'journalDays' | 'parts'>,
): string {
  switch (q.key) {
    case 'pair':
      return `${q.habitName} ${days(q.habitDays)} and journal ${days(q.journalDays)}`;
    case 'area':
      return `Hit every ${q.areaName} target`;
    case 'habit':
      return `${q.habitName} on ${days(q.habitDays)}`;
    case 'mood':
      return `Log mood on ${days(q.parts[0]?.of ?? 7)}`;
    case 'tasks':
      return `Finish ${q.parts[0]?.of ?? 5} ${q.parts[0]?.of === 1 ? 'task' : 'tasks'}`;
  }
}

/** A part's row: its name, and on the right "2 of 3 days" or "Can’t be reached this week". */
export function partText(p: QuestPart): { name: string; right: string } {
  if (p.cant) return { name: p.name, right: 'Can’t be reached this week' };
  const of = `${p.done} of ${p.of}`;
  if (p.kind === 'target' && p.done >= p.of) return { name: p.name, right: 'Target hit' };
  switch (p.kind) {
    case 'target':
      return { name: p.name, right: `${of} this week` };
    case 'tasks':
      return { name: p.name, right: `${of} done` };
    default:
      return { name: p.name, right: `${of} ${p.of === 1 ? 'day' : 'days'}` };
  }
}

/** The toast line of a finished quest. */
export const questLine = (title: string): string => `Quest done · ${title}`;
/** The toast line of an unlocked achievement. */
export const achievementLine = (title: string): string => `Achievement · ${title}`;
/** "3 achievements earned": a history catch-up. */
export const earnedSummary = (n: number): string => `${n} achievements earned`;

/** The tile's progress line, never earned: "Not yet", "61 of 100 · Workout", "2 of 4 weeks". */
export function progressLine(
  def: Pick<AchievementDef, 'unit' | 'of' | 'perHabit'>,
  p: Pick<AchievementProgress, 'now'>,
  habit: string | null,
): string {
  if (p.now === 0) return 'Not yet';
  const base = `${fmt(p.now)} of ${fmt(def.of)}`;
  if (def.perHabit && habit) return `${base} · ${habit}`;
  return def.unit === 'week' ? `${base} weeks` : base;
}

/** The "of N days" unit a sheet's closest line uses. */
export const closestLine = (habit: string, now: number, of: number): string =>
  `${habit} is closest: ${fmt(now)} of ${fmt(of)} days.`;
