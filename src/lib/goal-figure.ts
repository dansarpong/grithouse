import type { Goal, GoalStatus, GoalType, LocalDate } from '../core';
import { closedOn } from '../core';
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

/** "19 / 48", "5 / 12 wks", "620 / 1,000 min", "12 / 30 days", "44%" or "Not started": a goal's count in the laptop list. */
export function listCount(goal: Counted, count: number, status: GoalStatus): string {
  if (status === 'not_started') return 'Not started';
  if (goal.type === 'mixed') return `${count}%`;
  if (goal.type === 'amount')
    return `${grouped(count)} / ${grouped(goal.target)} ${unitOf(goal)}`.trim();
  if (goal.type === 'streak') return `${count} / ${goal.target} days`;
  return `${count} / ${goal.target}${goal.type === 'consistency' ? ` ${one(goal.target) ? 'wk' : 'wks'}` : ''}`;
}

/** `countText` for every type: "620/1,000 min", "12/30 days" or "44%" as well. */
export function countOf(goal: Counted, count: number): string {
  if (goal.type === 'mixed') return `${count}%`;
  if (goal.type === 'amount')
    return `${grouped(count)}/${grouped(goal.target)} ${unitOf(goal)}`.trim();
  if (goal.type === 'streak') return `${count}/${goal.target} days`;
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
    return { big: String(count), small: `/ ${goal.target} days${page ? ' in a row' : ''}` };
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
