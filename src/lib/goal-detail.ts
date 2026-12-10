import {
  daysBetween,
  nextWeek,
  ticksPerWeek,
  weekDates,
  weekStartOf,
  weeksFrom,
  type Goal,
  type LocalDate,
  type WeekRule,
} from '../core';
import { dayMonth, fullDate, fromLocalDate, shortDate } from './dates';
import type { RunState } from '../core/goal-types';
import { unitText, weeksText } from './goal-text';

export type Fact = [label: string, value: string];
export type WeekCell = 'hit' | 'open' | 'nowhit' | 'now' | 'ahead';

const weeks = weeksText;
const grouped = (n: number) => n.toLocaleString('en');
const dayText = (n: number) => `${grouped(n)} ${n === 1 ? 'day' : 'days'}`;
const round1 = (n: number) => Math.round(n * 10) / 10;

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
      ? 'Each tick adds 1.'
      : goal.type === 'amount'
        ? `Adds up the ${goal.unit?.trim() ?? ''} logged.`.replace('the  ', 'the ')
        : goal.type === 'streak'
          ? 'The longest run of days on which every linked habit due was done.'
          : goal.type === 'mixed'
            ? 'Its projects’ tasks and its habits’ due days, weighted.'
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
  goal: Pick<Goal, 'type' | 'status'> & Partial<Pick<Goal, 'unit'>>,
  closed: LocalDate | null,
  count: number,
  target: number,
): string {
  const verb = goal.status === 'achieved' ? 'Achieved' : 'Dropped';
  const of =
    goal.type === 'mixed'
      ? `${count}%`
      : `${count} of ${
          goal.type === 'consistency'
            ? weeks(target)
            : goal.type === 'amount'
              ? `${grouped(target)} ${goal.unit?.trim() ?? ''}`.trim()
              : goal.type === 'streak'
                ? dayText(target)
                : target
        }`;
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
        ['Counted', `${count} of ${weeks(running)}`],
      ];
}

/** "You’ve reached 48 of 48." Above the target it names the target alone. */
export function reachedText(goal: Pick<Goal, 'type' | 'target' | 'unit'>): string {
  if (goal.type === 'streak')
    return `You’ve reached your target of ${dayText(goal.target)} in a row.`;
  if (goal.type === 'mixed') return 'You’ve reached 100%.';
  if (goal.type === 'amount')
    return `You’ve reached your target of ${grouped(goal.target)} ${goal.unit?.trim() ?? ''}.`;
  return `You’ve reached your target of ${goal.target} ${unitText(goal, goal.target)}.`;
}

const MAX_CELLS = 520;

/** One cell per week from the first week to the last: counted, not counted, this week, ahead. */
export function weekCells(
  goal: Pick<Goal, 'target' | 'ends_on'>,
  counted: ReadonlySet<LocalDate>,
  from: LocalDate,
  today: LocalDate,
  weekStart: WeekRule,
): WeekCell[] {
  const first = weekStartOf(from, weekStart);
  const thisWeek = weekStartOf(today, weekStart);
  const last = goal.ends_on
    ? weekStartOf(goal.ends_on, weekStart)
    : weeksFrom(first, goal.target - 1, weekStart);
  const end = last > thisWeek ? last : thisWeek;
  const out: WeekCell[] = [];
  for (let w = first; w <= end && out.length < MAX_CELLS; w = nextWeek(w, weekStart)) {
    if (w > thisWeek) out.push('ahead');
    else if (w === thisWeek) out.push(counted.has(w) ? 'nowhit' : 'now');
    else out.push(counted.has(w) ? 'hit' : 'open');
  }
  return out;
}

export function weeksLabel(cells: readonly WeekCell[], target: number): string {
  const hit = cells.filter((c) => c === 'hit' || c === 'nowhit').length;
  const ahead = cells.filter((c) => c === 'ahead').length;
  const now = cells.includes('nowhit') ? 'this week counted' : 'this week not yet';
  return `${hit} of ${weeks(target)} counted so far; ${now}; ${ahead} ${ahead === 1 ? 'week' : 'weeks'} ahead.`;
}

/**
 * The facts row of an open Amount, Run or Mixed goal (request #169): time and pace drop out without an
 * end date; a future start shows how long until it begins.
 */
export function typedFacts(
  goal: Pick<Goal, 'type' | 'target' | 'unit' | 'starts_on' | 'ends_on'>,
  count: number,
  today: LocalDate,
  run: RunState | undefined,
  items: number,
): Fact[] {
  const unit = goal.unit?.trim() ?? '';
  if (goal.starts_on && goal.starts_on > today) {
    const until: Fact = ['Starts in', weeks(Math.ceil(daysBetween(today, goal.starts_on) / 7))];
    const aim: Fact =
      goal.type === 'amount'
        ? ['Target', `${grouped(goal.target)} ${unit}`.trim()]
        : goal.type === 'streak'
          ? ['Target', dayText(goal.target)]
          : ['Items', String(items)];
    if (!goal.ends_on) return [until, aim];
    const lasts = Math.max(1, Math.ceil((daysBetween(goal.starts_on, goal.ends_on) + 1) / 7));
    return [
      until,
      ['Lasts', weeks(lasts)],
      goal.type === 'amount' ? ['Pace needed', `${round1(goal.target / lasts)} a week`] : aim,
    ];
  }
  const days = goal.ends_on ? daysBetween(today, goal.ends_on) : null;
  if (goal.ends_on && days !== null && days < 0) {
    const ended: Fact = ['Ended', shortDate(fromLocalDate(goal.ends_on))];
    if (goal.type === 'amount')
      return [['To go', `${grouped(Math.max(0, goal.target - count))} ${unit}`.trim()], ended];
    if (goal.type === 'streak') return [['Longest', dayText(count)], ended];
    return [['Items', String(items)], ended];
  }
  if (goal.type === 'amount') {
    const toGo = Math.max(0, goal.target - count);
    const out: Fact[] = [['To go', `${grouped(toGo)} ${unit}`.trim()]];
    if (days === null) return out;
    const left = Math.max(1, Math.ceil(days / 7));
    out.push(days < 14 ? ['Days left', String(days + 1)] : ['Weeks left', String(left)]);
    out.push([
      'Pace needed',
      days < 7 ? `${grouped(toGo)} this week` : `${round1(toGo / left)} a week`,
    ]);
    return out;
  }
  if (goal.type === 'streak') {
    const going = run?.restarting ? 'Starts again next due day' : dayText(run?.current ?? 0);
    const out: Fact[] = [
      ['Longest', dayText(count)],
      ['Going now', going],
    ];
    if (days !== null) out.push(['Days left', String(days + 1)]);
    return out;
  }
  const out: Fact[] = [];
  if (days !== null) out.push(['Weeks left', days < 7 ? 'This week' : String(Math.ceil(days / 7))]);
  out.push(['Items', String(items)]);
  return out;
}

/** An Amount goal's amount per week over the last 8 weeks (what the days netted; never below 0). */
export function amountWeeks(
  moves: readonly { date: LocalDate; amount: number }[],
  today: LocalDate,
  weekStart: WeekRule,
): { week: LocalDate; count: number }[] {
  const out = ticksPerWeek([], today, weekStart);
  for (const m of moves) {
    const cell = out.find((c) => c.week === weekStartOf(m.date, weekStart));
    if (cell) cell.count += m.amount;
  }
  return out.map((c) => ({ ...c, count: Math.max(0, c.count) }));
}

export type RunCell = 'kept' | 'missed' | 'none' | 'covered' | 'today' | 'blank';

/** The Run goal's last 8 weeks, a square a day, the week of today last; days outside the goal are blank. */
export function runCells(
  days: readonly { date: LocalDate; kind: Exclude<RunCell, 'blank'> }[],
  today: LocalDate,
  weekStart: WeekRule,
  weeks = 8,
): RunCell[] {
  const byDate = new Map(days.map((d) => [d.date, d.kind]));
  const out: RunCell[] = [];
  for (let i = 0; i < weeks; i++) {
    const dates = weekDates(weeksFrom(today, i - (weeks - 1), weekStart), weekStart);
    for (let j = 0; j < 7; j++) out.push((dates[j] && byDate.get(dates[j]!)) || 'blank');
  }
  return out;
}

export function runLabel(
  cells: readonly RunCell[],
  short: readonly { week: LocalDate; days: number }[] = [],
): string {
  const n = (k: RunCell) => cells.filter((c) => c === k).length;
  const notes = short.map(
    (w) => ` The week of ${dayMonth(w.week)} has ${w.days} days: the week start changed.`,
  );
  return `Last 8 weeks, a square a day: ${n('kept')} kept the run, ${n('missed')} due and not done, ${n('none')} with nothing due, ${n('covered')} covered by a freeze.${notes.join('')}`;
}

/** The weeks among the last 8 with fewer than 7 days (a week-start change). */
export function shortWeeks(
  today: LocalDate,
  weekStart: WeekRule,
  weeks = 8,
): { week: LocalDate; days: number }[] {
  const out: { week: LocalDate; days: number }[] = [];
  for (let i = 0; i < weeks; i++) {
    const week = weeksFrom(today, i - (weeks - 1), weekStart);
    const days = weekDates(week, weekStart).length;
    if (days < 7) out.push({ week, days });
  }
  return out;
}
