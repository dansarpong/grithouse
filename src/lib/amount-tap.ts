import { levelAt, type Checkin, type Goal } from '../core';
import { setLevelPending } from '../db/game';
import { buzz, TICK_BUZZ } from './game';
import { weekdayName } from './dates';
import { habits } from './habits.svelte';
import { tapExtras } from './progress-lazy';
import { tickEffect } from './goal-text';
import { rowXpNote } from '../core/xp';
import { fmt } from './num';
import { ui } from './ui.svelte';

export interface LogTap {
  id: string;
  date: string;
  n: number;
  action: Checkin['action'];
  /** The day's total and target before this log. */
  total: number;
  target: number;
  xpBefore: number;
  /** What this log earns: only the log that first reaches the target. */
  gain: number;
  goals: readonly (readonly [Goal, number])[];
  opener: HTMLElement | null;
  written: Promise<{ ok: true } | { ok: false; kind: 'full' | 'other' }>;
  setHot: (ids: string[]) => void;
}

/** The taps the toast on screen holds, so quick taps merge into it and Undo takes them all back. */
let held: {
  toast: number;
  habit: string;
  date: string;
  taps: number;
  /** What the merged taps added to the toast: quest and achievement lines, and their XP. */
  lines: string[];
  xp: number;
} | null = null;

const when = (date: string) => (date === habits.today ? 'today' : weekdayName(date));

/** The line every amount toast carries: where the day stands. */
const standing = (name: string, total: number, target: number, unit: string, date: string) =>
  `${name} · ${fmt(total)} of ${fmt(target)} ${unit} ${when(date)}`;

function notSaved(tap: LogTap, name: string, unit: string, kind: 'full' | 'other') {
  const add = tap.action === 'add';
  ui.showError(
    add
      ? `${name} wasn’t logged`
      : `${name} is still at ${fmt(tap.total)} of ${fmt(tap.target)} ${unit}`,
    kind === 'full'
      ? `This device is out of storage. Free up some space, then ${add ? 'tap + again' : 'try again'}.`
      : add
        ? 'That change wasn’t saved on this device. Tap + to try again.'
        : 'That change wasn’t saved on this device. Try again.',
    undefined,
    `${tap.id}|${tap.date}`,
  );
}

/**
 * What follows an amount log (M11): the error when it didn't land, else the toast and its XP chip. Taps
 * made while a toast for the same habit and day still shows merge into it ("+3 → ..."), and its Undo
 * takes back every one of them. A removal shows no toast.
 */
export async function afterLog(tap: LogTap): Promise<void> {
  const habit = habits.habit(tap.id);
  if (!habit) return;
  const unit = habit.unit ?? '';
  if (ui.toast?.error && ui.toast.key === `${tap.id}|${tap.date}`) ui.dismissToast();
  const result = await tap.written;
  if (!habits.ready) return;
  if (!result.ok) {
    notSaved(tap, habit.name, unit, result.kind);
    return;
  }
  if (tap.action === 'remove') {
    if (!ui.toast?.error) ui.dismissToast();
    held = null;
    return;
  }
  buzz(TICK_BUZZ);
  const total = habits.amountOf(tap.id, tap.date);
  const target = tap.target;
  const merged =
    held && held.toast === ui.toast?.id && held.habit === tap.id && held.date === tap.date
      ? held
      : null;
  const taps = merged ? merged.taps + tap.n : tap.n;
  const done = habits.stateOf(tap.id, tap.date) === 'done';
  const reached = tap.total < target && total >= target;
  const changes = tap.goals.map(([goal, before]) => ({
    goal,
    before,
    after: habits.goalsOfHabit(tap.id).find((g) => g.goal.id === goal.id)?.progress.count ?? before,
    counts: true,
  }));
  const hot = changes.filter((c) => c.after > c.before).map((c) => c.goal.id);
  const first = changes[0];
  let title = standing(habit.name, total, target, unit, tap.date);
  let line = reached || done ? 'Done for today' : '';
  if (first) {
    const { goal, before, after } = first;
    const count = `${fmt(after)}/${fmt(goal.target)}`;
    if (goal.type === 'amount') title = `+${fmt(taps)} → ${goal.name} · ${count}`;
    // Run: the toast names the goal once the day is decided; before that it is the habit's plain one.
    else if (goal.type === 'streak') {
      if (after > before)
        title = `Day ${fmt(after)} in a row → ${goal.name} · ${fmt(after)}/${fmt(goal.target)}`;
    } else if (goal.type === 'mixed')
      title =
        after > before
          ? `+${after - before}% → ${goal.name} · ${after}%`
          : `→ ${goal.name} · ${after}%`;
    else
      title = tickEffect(
        habit.name,
        { done: 0, target: 0, hit: false },
        changes,
        tap.date === habits.today ? undefined : weekdayName(tap.date),
      ).line;
    if (title !== line && !(goal.type === 'streak' && after <= before))
      if (!(goal.type === 'streak' && after <= before))
        line = standing(habit.name, total, target, unit, tap.date);
  }
  tap.setHot(hot);
  const undo = () => {
    const taken = held?.taps ?? tap.n;
    held = null;
    tap.setHot([]);
    void habits.logAmount(tap.id, tap.date, taken, 'remove').then((r) => {
      if (!r.ok) notSaved({ ...tap, action: 'remove', total }, habit.name, unit, r.kind);
    });
  };
  const note = habits.settings.game && habits.settings.full ? rowXpNote(tap.gain) : null;
  if (note) ui.rowXp = { id: tap.id, date: tap.date, text: note };
  const more = await tapExtras();
  const lines = [...(merged?.lines ?? []), ...more.lines];
  const questXp = (merged?.xp ?? 0) + more.xp;
  const gained = (habits.settings.game ? tap.gain : 0) + questXp;
  // What this tap itself earned: a merged tap's earlier quest XP is already in `xpBefore`.
  const earned = (habits.settings.game ? tap.gain : 0) + more.xp;
  const crosses = earned > 0 && levelAt(tap.xpBefore + earned).level > levelAt(tap.xpBefore).level;
  if (crosses)
    await habits.enqueue((db) =>
      setLevelPending(db, levelAt(tap.xpBefore + earned).level, levelAt(tap.xpBefore).level),
    );
  const leveled =
    crosses &&
    (await import('./game-write')
      .then((m) => m.levelUpFor(tap.xpBefore, earned, tap.opener))
      .catch(() => false));
  if (!habits.ready) return;
  if (leveled) ui.holdToast(title, line, undo, gained, lines);
  else ui.showToast(title, line, undo, gained, lines);
  held = { toast: ui.toast?.id ?? 0, habit: tap.id, date: tap.date, taps, lines, xp: questXp };
}
