import type { WeekStarts } from './prefs';
import type { LinkLike } from './goals';
import {
  daysBetween,
  weekEnd,
  weekStartOf,
  type WeekRule,
  weeklyProgress,
  type CheckinEvent,
  type ScheduleVersion,
} from './habits';
import { taskXpEntries, XP_TASK, XP_TASK_HIGH } from './tasks';
import type { LocalDate } from './types';

export const XP_TICK = 10;
export const XP_TICK_LINKED = 15;
export const XP_WEEK_TARGET = 50;
export const XP_MOOD = 5;
export const XP_JOURNAL = 5;
export const XP_REVIEW = 25;

/** What a finished weekly quest pays, by template key (M12): fixed, once per quest per week. */
export const QUEST_XP: Readonly<Record<string, number>> = {
  pair: 100,
  area: 75,
  habit: 50,
  mood: 50,
  tasks: 50,
};

/** The XP of a `quest_completed` event: its `ref_id` is the week's first day, a colon and the template key. */
export function questXp(ref: string): number {
  return QUEST_XP[ref.slice(ref.indexOf(':') + 1)] ?? 0;
}

/** A (habit, day) that a check-in was ever added for, undone or not. */
export interface TickDay {
  habit_id: string;
  local_date: LocalDate;
  /** When it was logged (an HLC stamp): orders it against schedule edits. Absent counts as latest. */
  created_hlc?: string;
}

interface TickStamp {
  habit: string;
  date: LocalDate;
  at: string;
}

/** Sorts after every stamp: a tick still being written. */
const LATEST = '\uffff';

export interface XpInput {
  /** Every (habit, day) with an 'add' check-in in the log. Duplicates and undone ticks are fine. */
  ticks: readonly TickDay[];
  schedulesOf: (habitId: string) => readonly ScheduleVersion[];
  links: readonly (LinkLike & { habit_id: string })[];
  /** Every day a mood was ever set (a clear or a change later doesn't remove it). */
  moodDates: readonly LocalDate[];
  /** The `ref_id` (the reviewed week's first day) of every Sunday review ever recorded. */
  reviews?: readonly string[];
  /** Every `task_completed` event (`ref_id` per `taskRef`): XP never leaves with a reopened or deleted task. */
  taskEvents?: readonly { ref_id: string; local_date: LocalDate }[];
  /** Every `journal_entry` event (`ref_id` is the local day): XP never leaves with a deleted entry. */
  journalEvents?: readonly { ref_id: string; local_date: LocalDate }[];
  /** Every `quest_completed` event (`ref_id` is `<week's first day>:<template>`): paid once, never taken back. */
  questEvents?: readonly { ref_id: string; local_date: LocalDate }[];
  weekStart: WeekRule;
  /** Week-start lists saved and then cancelled or replaced before they began: their short weeks still pay. */
  weekStartsDropped?: readonly { list: WeekStarts; at: string }[];
  today: LocalDate;
}

export interface XpTotals {
  total: number;
  /** Distinct (habit, day) pairs. */
  ticks: number;
  /** Of those, the ones on a day the habit was linked to a goal. */
  linked: number;
  /** Habit-weeks whose target was met by the ticks ever added. */
  weeks: number;
  moods: number;
  /** Distinct weeks reviewed on a Sunday. */
  reviews: number;
  /** Distinct tasks completed. */
  tasks: number;
  /** Distinct days with a journal entry. */
  journal: number;
  /** Distinct quests finished. */
  quests: number;
}

/**
 * XP, derived and never stored. It is counted from what was ever logged, not from what is
 * ticked now, so undoing a tick or unlinking a habit later never takes XP away:
 * - a tick earns 10, or 15 when a link was in force on that day, once per (habit, day);
 * - a habit's week earns 50 once the ticks ever added meet that week's target (the rule
 *   `weeklyProgress` uses), once per habit and week;
 * - a day with a mood earns 5, once per day;
 * - a task completed earns 5, or 10 if it was high priority when completed, once per task (from its
 *   `task_completed` events: reopening removes none, completing again adds none);
 * - a day with a journal entry earns 5 (its `journal_entry` event, unique per day: more entries, edits,
 *   deleting or restoring change nothing);
 * - a quest finished pays its template's fixed XP (`QUEST_XP`) once per (week, template): its
 *   `quest_completed` event is never removed, so undoing the tick that finished it keeps it;
 * - a week reviewed on a Sunday (an `activity_event`, unique per week) earns 25, and its event is
 *   never removed, so a later change of week start can't take it back.
 * Nothing one device does lowers it; only deleting the data itself (after its 30 days) does, and
 * one exception: two devices' offline edits merging out of stamp order (an earlier-stamped target
 * raise or unlink from the other device, pulled after this one's tick) re-judge a week or a link
 * and can lower the total. That is accepted, not stored away.
 * Weeks are bucketed by the week rule in force on each tick's day, so a change of start never
 * re-buckets weeks already paid; a week judged hit under a pending change that was then cancelled
 * stays paid (`weekStartsDropped`).
 */
export function computeXp(input: XpInput): XpTotals {
  // One entry per (habit, day), stamped with its earliest add.
  const days = new Map<string, TickStamp>();
  for (const t of input.ticks) {
    const key = `${t.habit_id}|${t.local_date}`;
    const at = t.created_hlc ?? LATEST;
    const prior = days.get(key);
    if (!prior) days.set(key, { habit: t.habit_id, date: t.local_date, at });
    else if (at < prior.at) prior.at = at;
  }
  let linked = 0;
  for (const t of days.values()) {
    // The closing day of a link still counts: unlinking today must not take today's 5 back.
    if (
      input.links.some(
        (l) =>
          l.habit_id === t.habit &&
          !l.deleted_at &&
          l.linked_on <= t.date &&
          (l.unlinked_on === null || t.date <= l.unlinked_on),
      )
    )
      linked += 1;
  }
  // Per habit, newest rule first: what is in force on a day is the first one that began by then
  // (a later stamp breaking a tie), so a week needs only the rules that began in it and the first
  // earlier one that was known at the moment judged.
  const ordered = new Map<string, ScheduleVersion[]>();
  const rulesOf = (habit: string) => {
    let list = ordered.get(habit);
    if (!list) {
      list = input
        .schedulesOf(habit)
        .filter((v) => !v.deleted_at)
        .sort(
          (x, y) =>
            (x.effective_from < y.effective_from
              ? 1
              : x.effective_from > y.effective_from
                ? -1
                : 0) ||
            (x.created_hlc < y.created_hlc ? 1 : x.created_hlc > y.created_hlc ? -1 : 0),
        );
      ordered.set(habit, list);
    }
    return list;
  };
  // The (habit, week) pairs that hit, judged under `rule`. A week is counted once however many
  // rules judge it: a week start that was saved and then cancelled or replaced before it began
  // (`weekStartsDropped`) still pays the short week it made, so cancelling never takes XP back.
  const hits = new Set<string>();
  const judge = (rule: WeekRule, onlyBefore: LocalDate | null, upTo: string | null) => {
    const byWeek = new Map<string, { habit: string; week: LocalDate; ticks: TickStamp[] }>();
    for (const t of days.values()) {
      if (upTo !== null && t.at > upTo) continue;
      const week = weekStartOf(t.date, rule);
      if (onlyBefore !== null && week >= onlyBefore) continue;
      const wk = `${t.habit}|${week}`;
      const entry = byWeek.get(wk);
      if (entry) entry.ticks.push(t);
      else byWeek.set(wk, { habit: t.habit, week, ticks: [t] });
    }
    for (const { habit, week, ticks } of byWeek.values()) {
      if (hits.has(`${habit}|${week}`)) continue;
      const last = weekEnd(week, rule);
      const rules = rulesOf(habit);
      // A rule that takes effect after the week ends can't change its answer.
      const from = rules.findIndex((v) => v.effective_from <= last);
      const upto = from < 0 ? rules.length : from;
      const rel = rules.slice(upto);
      const inWeek = rel.filter((v) => v.effective_from >= week);
      const before = rel.slice(inWeek.length);
      ticks.sort((x, y) => (x.at < y.at ? -1 : x.at > y.at ? 1 : 0));
      const firstTick = ticks[0]!.at;
      // A week counts if it hit at any moment: judged by the rules and the ticks logged up to that
      // moment (their stamps order them), so raising the target or adding a set day afterwards
      // never un-hits it. Only a tick or a new rule can change the answer, so those are the moments,
      // and none before the week's first tick can.
      const moments = new Set<string>(ticks.map((t) => t.at));
      for (const v of rel) if (v.created_hlc >= firstTick) moments.add(v.created_hlc);
      for (const at of [...moments].sort()) {
        const events: CheckinEvent[] = ticks
          .filter((t) => t.at <= at)
          .map((t) => ({
            id: t.date,
            habit_id: habit,
            local_date: t.date,
            action: 'add',
            created_hlc: '',
            deleted_at: null,
          }));
        const known = inWeek.filter((v) => v.created_hlc <= at);
        const earlier = before.find((v) => v.created_hlc <= at);
        const versions = earlier ? [...known, earlier] : known;
        if (weeklyProgress(versions, events, habit, week, rule, input.today).hit) {
          hits.add(`${habit}|${week}`);
          break;
        }
      }
    }
  };
  judge(input.weekStart, null, null);
  // Only the weeks before a dropped change's first day can differ from the rule in force.
  // and only on ticks made by the moment it was dropped: a tick after the cancel was never judged under it.
  for (const { list, at } of input.weekStartsDropped ?? [])
    if (list.length) judge(list, list[list.length - 1]![0], at);
  const weeks = hits.size;
  const moodDays = new Set(input.moodDates);
  const reviewWeeks = new Set(input.reviews ?? []);
  const taskDone = taskXpEntries(input.taskEvents ?? []);
  const journalEntries = new Set((input.journalEvents ?? []).map((e) => e.ref_id));
  const questRefs = new Set((input.questEvents ?? []).map((e) => e.ref_id));
  let questTotal = 0;
  for (const ref of questRefs) questTotal += questXp(ref);
  const total =
    questTotal +
    taskDone.reduce((n, t) => n + (t.high ? XP_TASK_HIGH : XP_TASK), 0) +
    (days.size - linked) * XP_TICK +
    linked * XP_TICK_LINKED +
    weeks * XP_WEEK_TARGET +
    moodDays.size * XP_MOOD +
    journalEntries.size * XP_JOURNAL +
    reviewWeeks.size * XP_REVIEW;
  return {
    total,
    ticks: days.size,
    linked,
    weeks,
    moods: moodDays.size,
    reviews: reviewWeeks.size,
    tasks: taskDone.length,
    journal: journalEntries.size,
    quests: questRefs.size,
  };
}

/** The earliest day anything earned XP, for the level-up sentence's span. */
export function firstXpDay(input: Pick<XpInput, 'ticks' | 'moodDates'>): LocalDate | null {
  let first: LocalDate | null = null;
  for (const d of [...input.ticks.map((t) => t.local_date), ...input.moodDates])
    if (first === null || d < first) first = d;
  return first;
}

/** Whole days the XP spans, first earning day to `today`, both counted. */
export function xpSpanDays(first: LocalDate | null, today: LocalDate): number {
  return first === null ? 0 : Math.max(1, daysBetween(first, today) + 1);
}

/** The XP a level starts at: levels get harder, each step costing 60 XP more than the last. */
export function levelStart(level: number): number {
  return (level - 1) * (30 * level + 40);
}

export interface Level {
  level: number;
  /** XP the level began at, and where the next one begins. */
  start: number;
  next: number;
}

export function levelAt(xp: number): Level {
  let level = 1;
  while (levelStart(level + 1) <= xp) level += 1;
  return { level, start: levelStart(level), next: levelStart(level + 1) };
}

type Replayed =
  | { kind: 0; day: LocalDate; tick: TickDay }
  | { kind: 1; day: LocalDate }
  | { kind: 2; day: LocalDate; week: string }
  | { kind: 3; day: LocalDate; ref: string }
  | { kind: 4; day: LocalDate; ref: string }
  | { kind: 5; day: LocalDate; ref: string };

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * The XP a level was reached with: the log replayed in day order (a tick on its day, a mood on its
 * day, a review on its week's last day, ties by tick stamp) up to the event that reached the
 * level's start. `endDay` is that event's day; null when the log hasn't reached it (then `totals`
 * is everything so far). Moods and reviews after the span aren't counted.
 */
export function xpAtLevel(
  input: XpInput,
  start: number,
): { totals: XpTotals; endDay: LocalDate | null } {
  const now = computeXp(input);
  if (now.total < start) return { totals: now, endDay: null };
  const events: Replayed[] = [
    ...input.ticks.map((tick): Replayed => ({ kind: 0, day: tick.local_date, tick })),
    ...[...new Set(input.moodDates)].map((day): Replayed => ({ kind: 1, day })),
    ...[...new Set(input.reviews ?? [])].map((week): Replayed => ({
      kind: 2,
      day: weekEnd(week, input.weekStart),
      week,
    })),
    ...(input.taskEvents ?? []).map((e): Replayed => ({
      kind: 3,
      day: e.local_date,
      ref: e.ref_id,
    })),
    ...(input.journalEvents ?? []).map((e): Replayed => ({
      kind: 4,
      day: e.local_date,
      ref: e.ref_id,
    })),
    ...(input.questEvents ?? []).map((e): Replayed => ({
      kind: 5,
      day: e.local_date,
      ref: e.ref_id,
    })),
  ].sort(
    (a, b) =>
      cmp(a.day, b.day) ||
      a.kind - b.kind ||
      (a.kind === 0 && b.kind === 0
        ? cmp(a.tick.created_hlc ?? LATEST, b.tick.created_hlc ?? LATEST)
        : 0),
  );
  const upTo = (k: number) => {
    const part = events.slice(0, k);
    return computeXp({
      ...input,
      ticks: part.flatMap((e) => (e.kind === 0 ? [e.tick] : [])),
      moodDates: part.flatMap((e) => (e.kind === 1 ? [e.day] : [])),
      reviews: part.flatMap((e) => (e.kind === 2 ? [e.week] : [])),
      taskEvents: part.flatMap((e) => (e.kind === 3 ? [{ ref_id: e.ref, local_date: e.day }] : [])),
      journalEvents: part.flatMap((e) =>
        e.kind === 4 ? [{ ref_id: e.ref, local_date: e.day }] : [],
      ),
      questEvents: part.flatMap((e) =>
        e.kind === 5 ? [{ ref_id: e.ref, local_date: e.day }] : [],
      ),
    });
  };
  let lo = 0;
  let hi = events.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (upTo(mid).total >= start) hi = mid;
    else lo = mid + 1;
  }
  return { totals: upTo(lo), endDay: events[lo - 1]?.day ?? null };
}

/**
 * The XP dated today's local date: ticks, week bonuses (dated by the tick that met the target),
 * mood, journal, tasks, quests and a review (dated its week's last day). The total less the total
 * of everything dated before today, so it is never negative.
 */
export function xpToday(input: XpInput): number {
  const before = (d: LocalDate) => d < input.today;
  const earlier = computeXp({
    ...input,
    ticks: input.ticks.filter((t) => before(t.local_date)),
    moodDates: input.moodDates.filter(before),
    reviews: (input.reviews ?? []).filter((w) => before(weekEnd(w, input.weekStart))),
    taskEvents: (input.taskEvents ?? []).filter((e) => before(e.local_date)),
    journalEvents: (input.journalEvents ?? []).filter((e) => before(e.local_date)),
    questEvents: (input.questEvents ?? []).filter((e) => before(e.local_date)),
  });
  return Math.max(0, computeXp(input).total - earlier.total);
}

/**
 * The note under a row after a tick (Full): "+15 XP", "+15 XP · target hit +50", or just
 * "Target hit +50" when the tick itself earned nothing. Null when the tap earned nothing.
 * Ticks pay 10 or 15, so a gain of 50 or more carries the week's bonus.
 */
export function rowXpNote(gain: number): string | null {
  if (gain <= 0) return null;
  const bonus = gain >= XP_WEEK_TARGET ? XP_WEEK_TARGET : 0;
  const tick = gain - bonus;
  if (!tick) return `Target hit +${bonus}`;
  return bonus ? `+${tick} XP · target hit +${bonus}` : `+${tick} XP`;
}
