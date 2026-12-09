import type { Goal, GoalStatus, GoalType, LocalDate } from '../core';
import { closedOn } from '../core';
import type { TypedShift } from '../core/results';
import type { TypedFigure } from '../core/goal-types';
import { mediumDate } from './dates';
import { countText } from './goal-text';

type Counted = Pick<Goal, 'type' | 'target'> & Partial<Pick<Goal, 'unit'>>;

const TYPE_NAME: Record<GoalType, string> = {
  total: 'Total',
  consistency: 'Consistency',
  amount: 'Amount',
  streak: 'Run',
  mixed: 'Mixed',
};
export const typeName = (type: GoalType): string => TYPE_NAME[type];

const grouped = (n: number) => n.toLocaleString('en');
const unitOf = (goal: Partial<Pick<Goal, 'unit'>>) => goal.unit?.trim() ?? '';
const one = (n: number) => n === 1;

const dayWord = (n: number) => (one(n) ? 'day' : 'days');

/** "19 / 48", "5 / 12 wks", "620 / 1,000 min", "12 / 30 days", "44%" or "Not started": a goal's count in the laptop list. */
export function listCount(goal: Counted, count: number, status: GoalStatus): string {
  if (status === 'not_started') return 'Not started';
  if (goal.type === 'mixed') return `${count}%`;
  if (goal.type === 'amount')
    return `${grouped(count)} / ${grouped(goal.target)} ${unitOf(goal)}`.trim();
  if (goal.type === 'streak') return `${count} / ${goal.target} ${dayWord(goal.target)}`;
  return `${count} / ${goal.target}${goal.type === 'consistency' ? ` ${one(goal.target) ? 'wk' : 'wks'}` : ''}`;
}

/** `countText` for every type: "620/1,000 min", "12/30 days" or "44%" as well. */
export function countOf(goal: Counted, count: number): string {
  if (goal.type === 'mixed') return `${count}%`;
  if (goal.type === 'amount')
    return `${grouped(count)}/${grouped(goal.target)} ${unitOf(goal)}`.trim();
  if (goal.type === 'streak') return `${count}/${goal.target} ${dayWord(goal.target)}`;
  return countText(goal, count);
}

/** The big figure and its small text: "620" "/ 1,000 min"; on a goal page a Run reads "/ 30 days in a row", Mixed "of the way". */
export function figureOf(
  goal: Counted,
  count: number,
  page: boolean,
): { big: string; small: string } {
  if (goal.type === 'mixed') return { big: `${count}%`, small: page ? 'of the way' : '' };
  if (goal.type === 'amount')
    return { big: grouped(count), small: `/ ${grouped(goal.target)} ${unitOf(goal)}`.trim() };
  if (goal.type === 'streak')
    return {
      big: String(count),
      small: `/ ${goal.target} ${dayWord(goal.target)}${page ? ' in a row' : ''}`,
    };
  const word =
    goal.type === 'consistency'
      ? one(goal.target)
        ? 'week'
        : 'weeks'
      : unitOf(goal) || (one(goal.target) ? 'tick' : 'ticks');
  return { big: String(count), small: `/ ${goal.target} ${word}` };
}

/** "Total · 19/48" / "Consistency · 5/12 wks" / "Run · 12/30 days": a goal in a checklist. */
export function checklistSub(goal: Counted, count: number): string {
  return `${typeName(goal.type)} · ${countOf(goal, count)}`;
}

/** The goals list line: the type, then one date. */
export function goalMeta(
  goal: Pick<Goal, 'type' | 'status' | 'starts_on' | 'ends_on' | 'achieved_on' | 'field_hlc'>,
  today: LocalDate,
  area?: string,
): string {
  const type = typeName(goal.type);
  const closed = closedOn(goal);
  let date: string;
  if (goal.status === 'achieved' && closed) date = `achieved ${mediumDate(closed)}`;
  else if (goal.status === 'dropped' && closed) date = `dropped ${mediumDate(closed)}`;
  else if (goal.starts_on && goal.starts_on > today) date = `starts ${mediumDate(goal.starts_on)}`;
  else if (goal.ends_on)
    date = `${goal.ends_on < today ? 'ended' : 'ends'} ${mediumDate(goal.ends_on)}`;
  else date = 'no end date';
  return `${area ? `${area} · ` : ''}${type} · ${date}`;
}

/** What a week moved an Amount, Run or Mixed goal: from its last figure before the week to its last in it. */
export function typedShift(
  goal: Counted & { unit: string | null },
  fig: TypedFigure | undefined,
  from: LocalDate,
  last: LocalDate,
  habitName: (id: string) => string | undefined,
): TypedShift | null {
  if (!fig) return null;
  const within = (d: LocalDate) => d >= from && d <= last;
  const span = <T extends { date: LocalDate }>(rows: readonly T[] | undefined) => {
    const all = rows ?? [];
    return { inWeek: all.filter((r) => within(r.date)), before: all.filter((r) => r.date < from) };
  };
  if (goal.type === 'amount') {
    const { inWeek, before } = span(fig.amount);
    if (!inWeek.length) return null;
    const names = inWeek.map((m) => habitName(m.habit_id)).filter((n): n is string => !!n);
    return {
      kind: 'amount',
      habits: [...new Set(names)],
      from: before.at(-1)?.total ?? 0,
      to: inWeek.at(-1)!.total,
      unit: unitOf(goal),
    };
  }
  if (goal.type === 'streak') {
    const { inWeek, before } = span(fig.run?.moves);
    if (!inWeek.length) return null;
    return {
      kind: 'run',
      habits: [],
      from: before.at(-1)?.longest ?? 0,
      to: inWeek.at(-1)!.longest,
      unit: '',
    };
  }
  if (goal.type === 'mixed') {
    const { inWeek, before } = span(fig.mixedMoves);
    if (!inWeek.length) return null;
    return {
      kind: 'mixed',
      habits: [],
      from: before.at(-1)?.pct ?? 0,
      to: inWeek.at(-1)!.pct,
      unit: '',
    };
  }
  return null;
}
