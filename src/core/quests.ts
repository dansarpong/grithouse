import {
  MAX_BACKFILL_DAYS,
  addDays,
  dayState,
  localDateOf,
  isDue,
  prevWeek,
  weekDates,
  weekEnd as ruleWeekEnd,
  weekLength,
  weeksFrom,
  type WeekRule,
  weeklyProgress,
  type CheckinEvent,
  type ScheduleVersion,
} from './habits';
import { createdDay } from './tasks';
import { QUEST_XP } from './xp';
import type { LocalDate, Task } from './types';

/** The most quests a week offers. */
export const MAX_QUESTS = 3;
/** Parts listed on a card; more habits in an area read "and N more". */
export const MAX_PARTS_LISTED = 3;
/** Journal days a quest asks for in a full week, and in a short one. */
export const JOURNAL_DAYS = 5;
export const JOURNAL_DAYS_SHORT = 3;
/** Tasks the tasks quest asks for, and the open tasks a week must start with for it to be offered. */
export const TASKS_ASKED = 5;
/** Weeks of history the habit quest looks back over. */
const LOOKBACK_WEEKS = 4;

export type QuestKey = 'pair' | 'area' | 'habit' | 'mood' | 'tasks';

/** The templates, in catalogue order (the order only breaks hash ties). */
export const QUEST_KEYS: readonly QuestKey[] = ['pair', 'area', 'habit', 'mood', 'tasks'];

export interface QuestHabit {
  id: string;
  name: string;
  area_id: string | null;
  schedules: readonly ScheduleVersion[];
  /** The day it was archived, when it was. */
  archivedOn: LocalDate | null;
  /** The day it was deleted, when it was. */
  deletedOn: LocalDate | null;
}

export interface QuestInput {
  userId: string;
  /** The week's first day. */
  week: LocalDate;
  weekStart: WeekRule;
  today: LocalDate;
  /** Days in this week: under 7 right after a change of week start. */
  weekLength?: number;
  habits: readonly QuestHabit[];
  areas: readonly { id: string; name: string }[];
  /** Every check-in as a tick event (an amount habit's day is done at its target), undone ones included. */
  ticks: readonly CheckinEvent[];
  /** The journal is on and set up. */
  journalOn: boolean;
  /** Days with a `journal_entry` event. */
  journalDays: ReadonlySet<LocalDate>;
  /** Days a mood was ever set. */
  moodDays: ReadonlySet<LocalDate>;
  moodOn: boolean;
  tasksOn: boolean;
  /** `local_date` of every `task_completed` event. */
  taskDoneDates: readonly LocalDate[];
  /** Tasks open when the week began. */
  openTasksAtStart: number;
}

export type PartKind = 'days' | 'target' | 'journal' | 'mood' | 'tasks';

export interface QuestPart {
  kind: PartKind;
  /** The habit's name for habit parts. */
  name: string;
  habitId: string | null;
  /** Counted so far, never above `of`. */
  done: number;
  of: number;
  /** Not enough days are left this week to reach it. */
  cant: boolean;
}

export interface Quest {
  key: QuestKey;
  /** The `activity_event` ref_id: the week's first day, a colon and the template. */
  ref: string;
  week: LocalDate;
  xp: number;
  /** The habit (pair, habit) or area (area) the title names. */
  habitName: string | null;
  areaName: string | null;
  habitDays: number;
  journalDays: number;
  /** Parts listed. */
  parts: QuestPart[];
  /** Habits in an area beyond the ones listed. */
  more: number;
  /** Every part is met. */
  met: boolean;
  /** Every habit it was about went away this week: nothing is left to judge. */
  ended: boolean;
  /** One of the habits that went away was deleted, not archived (request #210). */
  goneDeleted: boolean;
}

export const questRef = (week: LocalDate, key: QuestKey): string => `${week}:${key}`;

/** FNV-1a: the same on every device, so the picks agree. */
export function hash32(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

const byHash = <T>(items: readonly T[], seed: string, id: (t: T) => string): T[] =>
  items
    .map((t) => ({ t, h: hash32(`${seed}|${id(t)}`), id: id(t) }))
    .sort((a, b) => a.h - b.h || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((x) => x.t);

/** The highest by `score`; equal scores fall back to the hash order (request #205). */
const mostBy = <T>(
  items: readonly T[],
  score: (t: T) => number,
  seed: string,
  id: (t: T) => string,
): T => byHash(items, seed, id).reduce((best, t) => (score(t) > score(best) ? t : best));

/** The week's days no later than its end: whether it is over. */
export const weekEnd = (week: LocalDate, weekLength = 7): LocalDate =>
  addDays(week, weekLength - 1);

/** The version list as it stood when the week began: an edit made that day isn't in it. */
const frozen = (h: QuestHabit, week: LocalDate): ScheduleVersion[] =>
  h.schedules.filter((v) => !v.deleted_at && v.effective_from < week);

const isGone = (h: QuestHabit, day: LocalDate): boolean =>
  (h.archivedOn !== null && h.archivedOn < day) || (h.deletedOn !== null && h.deletedOn < day);

/** Alive when the week began: it had a schedule and wasn't archived or deleted before it. */
const aliveAt = (h: QuestHabit, week: LocalDate): boolean =>
  frozen(h, week).length > 0 && !isGone(h, week);

/** The ticks of each habit inside [from, to], so a week is judged without walking all history. */
function ticksByHabit(
  ticks: readonly CheckinEvent[],
  from: LocalDate,
  to: LocalDate,
): Map<string, CheckinEvent[]> {
  const out = new Map<string, CheckinEvent[]>();
  for (const t of ticks) {
    if (t.deleted_at || t.local_date < from || t.local_date > to) continue;
    const list = out.get(t.habit_id);
    if (list) list.push(t);
    else out.set(t.habit_id, [t]);
  }
  return out;
}

/** A habit's target for the week (its weekly target, or its due days), as the week began. */
function targetOf(h: QuestHabit, week: LocalDate, weekStart: WeekRule): number {
  return weeklyProgress(frozen(h, week), [], h.id, week, weekStart).target;
}

/** How much of the last four weeks' asks the habit met: lower is where a quest helps most. */
function shareOf(
  h: QuestHabit,
  week: LocalDate,
  weekStart: WeekRule,
  ticks: ReadonlyMap<string, CheckinEvent[]>,
): number {
  let done = 0;
  let asked = 0;
  for (let n = 1; n <= LOOKBACK_WEEKS; n++) {
    const day = weeksFrom(week, -n, weekStart);
    const p = weeklyProgress(h.schedules, ticks.get(h.id) ?? [], h.id, day, weekStart, week);
    if (p.target > 0) {
      asked += p.target;
      done += Math.min(p.done, p.target);
    }
  }
  return asked === 0 ? Number.POSITIVE_INFINITY : done / asked;
}

/**
 * A week's quests (#173): up to three templates that apply, one each, ordered by a hash of the user
 * id and the week's first day so every device agrees, with habits, schedules and areas as they were
 * when the week began. Progress is read from the log up to `today` and never stored. A part keeps
 * the target it had on the first day; a habit archived or deleted in the week drops its part and the
 * quest is judged on the rest; freezes cover nothing here. Nothing is returned for a week that
 * doesn't begin after the first habit was made.
 */
export function weekQuests(input: QuestInput): Quest[] {
  const { week, weekStart, today } = input;
  const length = input.weekLength ?? weekLength(week, weekStart);
  const end = weekEnd(week, length);
  const seed = `${input.userId}|${week}`;
  const alive = input.habits.filter((h) => aliveAt(h, week));
  if (alive.length === 0) return [];
  const history = ticksByHabit(input.ticks, weeksFrom(week, -(LOOKBACK_WEEKS + 1), weekStart), end);
  const here = ticksByHabit(input.ticks, week, end);
  const targets = new Map(alive.map((h) => [h.id, targetOf(h, week, weekStart)]));
  const journalAsked = length < 7 ? JOURNAL_DAYS_SHORT : JOURNAL_DAYS;

  const applies = (key: QuestKey): boolean => {
    switch (key) {
      case 'pair':
        return input.journalOn && alive.some((h) => (targets.get(h.id) ?? 0) >= 3);
      case 'area':
        return input.areas.some((a) => alive.filter((h) => h.area_id === a.id).length >= 2);
      case 'habit':
        return alive.some((h) => (targets.get(h.id) ?? 0) >= 2);
      case 'mood':
        return input.moodOn;
      case 'tasks':
        return input.tasksOn && input.openTasksAtStart >= TASKS_ASKED;
    }
  };
  const picked = byHash(QUEST_KEYS.filter(applies), seed, (k) => k).slice(0, MAX_QUESTS);

  const daysLeft = (fn: (d: LocalDate) => boolean): number => {
    if (today > end) return 0;
    let n = 0;
    for (let d = today < week ? week : today; d <= end; d = addDays(d, 1)) if (fn(d)) n += 1;
    return n;
  };
  const habitPart = (h: QuestHabit, kind: 'days' | 'target'): QuestPart => {
    const versions = frozen(h, week);
    const events = here.get(h.id) ?? [];
    const p = weeklyProgress(versions, events, h.id, week, weekStart, today);
    const left = daysLeft(
      (d) =>
        (isDue(versions, d) || versions.some((v) => v.rule === 'times_per_week')) &&
        dayState(events, h.id, d) !== 'done',
    );
    const done = Math.min(p.done, p.target);
    return {
      kind,
      name: h.name,
      habitId: h.id,
      done,
      of: p.target,
      cant: done < p.target && today <= end && done + left < p.target,
    };
  };
  const journalPart = (): QuestPart => {
    let done = 0;
    for (const d of weekDates(week, weekStart).slice(0, length))
      if (input.journalDays.has(d)) done += 1;
    const left = daysLeft((d) => !input.journalDays.has(d));
    return {
      kind: 'journal',
      name: 'Journal',
      habitId: null,
      done: Math.min(done, journalAsked),
      of: journalAsked,
      cant: done < journalAsked && today <= end && done + left < journalAsked,
    };
  };
  const wentAway = (h: QuestHabit) =>
    (h.archivedOn !== null && h.archivedOn >= week) ||
    (h.deletedOn !== null && h.deletedOn >= week);

  return picked.map((key): Quest => {
    const base = {
      key,
      ref: questRef(week, key),
      week,
      xp: QUEST_XP[key] ?? 0,
      habitName: null as string | null,
      areaName: null as string | null,
      habitDays: 0,
      journalDays: 0,
      more: 0,
      ended: false,
      goneDeleted: false,
    };
    let parts: QuestPart[] = [];
    let lost = false;
    if (key === 'pair' || key === 'habit') {
      const pool =
        key === 'pair'
          ? alive.filter((h) => (targets.get(h.id) ?? 0) >= 3)
          : alive.filter((h) => (targets.get(h.id) ?? 0) >= 2);
      const h =
        key === 'pair'
          ? mostBy(
              pool,
              (x) => targets.get(x.id) ?? 0,
              `${seed}|pair`,
              (x) => x.id,
            )
          : [...pool].sort((a, b) => {
              const sa = shareOf(a, week, weekStart, history);
              const sb = shareOf(b, week, weekStart, history);
              return (
                (sa === sb ? 0 : sa < sb ? -1 : 1) ||
                hash32(`${seed}|habit|${a.id}`) - hash32(`${seed}|habit|${b.id}`) ||
                (a.id < b.id ? -1 : 1)
              );
            })[0]!;
      base.habitName = h.name;
      base.habitDays = targets.get(h.id) ?? 0;
      if (wentAway(h)) {
        lost = true;
        base.goneDeleted = h.deletedOn !== null;
      } else parts.push(habitPart(h, 'days'));
      if (key === 'pair') {
        base.journalDays = journalAsked;
        parts.push(journalPart());
      }
    } else if (key === 'area') {
      const area = mostBy(
        input.areas.filter((a) => alive.filter((h) => h.area_id === a.id).length >= 2),
        (a) => alive.filter((h) => h.area_id === a.id).length,
        `${seed}|area`,
        (a) => a.id,
      );
      base.areaName = area.name;
      const members = alive.filter((h) => h.area_id === area.id);
      const kept = members.filter((h) => !wentAway(h));
      lost = kept.length === 0;
      base.goneDeleted = members.some((h) => wentAway(h) && h.deletedOn !== null);
      parts = kept.map((h) => habitPart(h, 'target'));
      base.more = Math.max(0, parts.length - MAX_PARTS_LISTED);
    } else if (key === 'mood') {
      let done = 0;
      for (const d of weekDates(week, weekStart).slice(0, length))
        if (input.moodDays.has(d)) done += 1;
      const left = daysLeft((d) => !input.moodDays.has(d));
      parts = [
        {
          kind: 'mood',
          name: 'Mood',
          habitId: null,
          done: Math.min(done, length),
          of: length,
          cant: done < length && today <= end && done + left < length,
        },
      ];
    } else {
      const done = input.taskDoneDates.filter((d) => d >= week && d <= end).length;
      parts = [
        {
          kind: 'tasks',
          name: 'Tasks',
          habitId: null,
          done: Math.min(done, TASKS_ASKED),
          of: TASKS_ASKED,
          cant: false,
        },
      ];
    }
    const ended = parts.length === 0 && lost;
    return {
      ...base,
      parts,
      ended,
      met: parts.length > 0 && parts.every((p) => p.done >= p.of),
    };
  });
}

/** Parts met over parts asked, summed: the Today card's "5 of 6" and its bar. */
export function questShare(q: Pick<Quest, 'parts'>): { done: number; of: number } {
  let done = 0;
  let of = 0;
  for (const p of q.parts) {
    done += p.done;
    of += p.of;
  }
  return { done, of };
}

/** The unfinished quest closest to done (the highest share; ties by page order), or null. */
export function closestQuest<T extends Pick<Quest, 'parts' | 'ended'> & { done: boolean }>(
  quests: readonly T[],
): T | null {
  let best: T | null = null;
  let bestShare = -1;
  for (const q of quests) {
    if (q.done || q.ended) continue;
    const { done, of } = questShare(q);
    const share = of === 0 ? 0 : done / of;
    if (share > bestShare) {
      best = q;
      bestShare = share;
    }
  }
  return best;
}

/**
 * Which weeks' quests can still be finished at `today`: this week's, and each earlier week until
 * the 7-day window for logging its last day closes (a tick can be made up to 6 days late). Oldest
 * first. Normally that is last week; a one-day week made by a change of week start leaves two.
 */
export function openQuestWeeks(
  today: LocalDate,
  currentWeek: LocalDate,
  weekStart: WeekRule = 1,
): LocalDate[] {
  const out = [currentWeek];
  const earliest = addDays(today, -MAX_BACKFILL_DAYS);
  for (
    let w = prevWeek(currentWeek, weekStart);
    ruleWeekEnd(w, weekStart) >= earliest;
    w = prevWeek(w, weekStart)
  )
    out.unshift(w);
  return out;
}

/** Tasks open when `week` began: made before it, not done before it, not deleted before it. */
export function openTasksAt(
  tasks: readonly Pick<Task, 'created_hlc' | 'completed_on' | 'deleted_at' | 'status'>[],
  week: LocalDate,
): number {
  let n = 0;
  for (const t of tasks) {
    if (createdDay(t, localDateOf) >= week) continue;
    if (t.completed_on !== null && t.completed_on < week) continue;
    if (t.deleted_at && localDateOf(new Date(t.deleted_at)) < week) continue;
    n += 1;
  }
  return n;
}
