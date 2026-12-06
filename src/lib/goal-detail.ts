import {
  addDays,
  daysBetween,
  weekStartOf,
  type Goal,
  type IsoWeekday,
  type LocalDate,
} from '../core';
import { fullDate, fromLocalDate, shortDate } from './dates';
import { unitText } from './goal-text';

export type Fact = [label: string, value: string];
export type WeekCell = 'hit' | 'open' | 'nowhit' | 'now' | 'ahead';

const weeks = (n: number) => `${n} ${n === 1 ? 'week' : 'weeks'}`;
const round1 = (n: number) => Math.round(n * 10) / 10;
const singular = (unit: string) => (unit.endsWith('s') ? unit.slice(0, -1) : unit);

function habitList(names: readonly string[]): string {
  if (names.length === 0 || names.length > 2) return 'any habit that feeds it';
  return names.join(' or ');
}

/** The sentence under the title: how it counts, then its dates (request #42). */
export function ruleText(
  goal: Pick<Goal, 'type' | 'unit' | 'starts_on' | 'ends_on'>,
  habitNames: readonly string[],
  today: LocalDate,
): string {
  const how =
    goal.type === 'total'
      ? `Each ${singular(unitText(goal))} adds 1.`
      : `A week counts when ${habitList(habitNames)} hits its weekly target.`;
  const dates: string[] = [];
  if (goal.starts_on && goal.starts_on > today) dates.push(`Starts ${fullDate(goal.starts_on)}.`);
  if (goal.ends_on)
    dates.push(`${goal.ends_on < today ? 'Ended' : 'Ends'} ${fullDate(goal.ends_on)}.`);
  else dates.push('No end date.');
  return [how, ...dates].join(' ');
}

/** "Achieved Sunday 6 December 2026, at 48 of 48." */
export function closedText(
  goal: Pick<Goal, 'type' | 'status'>,
  closed: LocalDate | null,
  count: number,
  target: number,
): string {
  const verb = goal.status === 'achieved' ? 'Achieved' : 'Dropped';
  const of = `${count} of ${target}${goal.type === 'consistency' ? ' weeks' : ''}`;
  return `${verb} ${closed ? fullDate(closed) + ', ' : ''}at ${of}.`;
}

/** The facts row of an open goal. `from` is the day counting began (start date or first link). */
export function goalFacts(
  goal: Pick<Goal, 'type' | 'target' | 'starts_on' | 'ends_on'>,
  count: number,
  today: LocalDate,
  from: LocalDate,
): Fact[] {
  const total = goal.type === 'total';
  const toGo = Math.max(0, goal.target - count);
  const toGoText = total ? String(toGo) : weeks(toGo);
  if (goal.starts_on && goal.starts_on > today) {
    const until = weeks(Math.ceil(daysBetween(today, goal.starts_on) / 7));
    if (!goal.ends_on)
      return [
        ['Starts in', until],
        ['Target', total ? String(goal.target) : weeks(goal.target)],
      ];
    const lasts = Math.max(1, Math.ceil((daysBetween(goal.starts_on, goal.ends_on) + 1) / 7));
    return [
      ['Starts in', until],
      ['Lasts', weeks(lasts)],
      total ? ['Pace needed', `${round1(goal.target / lasts)} a week`] : ['To go', toGoText],
    ];
  }
  if (goal.ends_on && goal.ends_on < today)
    return [
      ['To go', toGoText],
      ['Ended', shortDate(fromLocalDate(goal.ends_on))],
    ];
  if (goal.ends_on) {
    const days = daysBetween(today, goal.ends_on);
    const left = Math.max(1, Math.ceil(days / 7));
    const under = days < 7;
    const leftText = under ? 'This week' : String(left);
    if (total)
      return [
        ['To go', toGoText],
        ['Weeks left', leftText],
        ['Pace needed', under ? `${toGo} this week` : `${round1(toGo / left)} a week`],
      ];
    return [
      ['To go', toGoText],
      ['Weeks left', leftText],
      ['Spare weeks', left >= toGo ? String(left - toGo) : 'None'],
    ];
  }
  const running = Math.max(1, Math.ceil((daysBetween(from, today) + 1) / 7));
  return total
    ? [
        ['To go', toGoText],
        ['Running', weeks(running)],
        ['Average', `${round1(count / running)} a week`],
      ]
    : [
        ['To go', toGoText],
        ['Running', weeks(running)],
        ['Counted', `${count} of ${running} weeks`],
      ];
}

/** "You’ve reached 48 of 48." Above the target it names the target alone. */
export function reachedText(count: number, target: number): string {
  return count > target ? `You’ve reached ${target}.` : `You’ve reached ${count} of ${target}.`;
}

const MAX_CELLS = 520;

/** One cell per week from the first week to the last: counted, not counted, this week, ahead. */
export function weekCells(
  goal: Pick<Goal, 'target' | 'ends_on'>,
  counted: ReadonlySet<LocalDate>,
  from: LocalDate,
  today: LocalDate,
  weekStart: IsoWeekday,
): WeekCell[] {
  const first = weekStartOf(from, weekStart);
  const thisWeek = weekStartOf(today, weekStart);
  const last = goal.ends_on
    ? weekStartOf(goal.ends_on, weekStart)
    : addDays(first, (goal.target - 1) * 7);
  const end = last > thisWeek ? last : thisWeek;
  const n = Math.min(MAX_CELLS, Math.floor(daysBetween(first, end) / 7) + 1);
  return Array.from({ length: n }, (_, i) => {
    const w = addDays(first, i * 7);
    if (w > thisWeek) return 'ahead';
    if (w === thisWeek) return counted.has(w) ? 'nowhit' : 'now';
    return counted.has(w) ? 'hit' : 'open';
  });
}

export function weeksLabel(cells: readonly WeekCell[], target: number): string {
  const hit = cells.filter((c) => c === 'hit' || c === 'nowhit').length;
  const ahead = cells.filter((c) => c === 'ahead').length;
  const now = cells.includes('nowhit') ? 'this week counted' : 'this week not yet';
  return `${hit} of ${target} weeks counted so far; ${now}; ${ahead} ${ahead === 1 ? 'week' : 'weeks'} ahead.`;
}
