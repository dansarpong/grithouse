import { guideFacts, type GuideInput } from '../core/goal-guide';
import type { LocalDate } from '../core';
import { fromLocalDate } from './dates';

export interface ReadBack {
  /** The sentence, then any further lines. */
  lines: string[];
  /** The last line is the warning (the alert icon); it never blocks Save. */
  warn: boolean;
}

/** "28 February 2027": day, month and year, never a weekday (#113). */
const DATE = (d: LocalDate) =>
  fromLocalDate(d)
    .toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
    .replace(',', '');

const num = (n: number) => n.toLocaleString('en-GB');
const plural = (n: number, one: string, many: string) => `${num(n)} ${n === 1 ? one : many}`;

/** "A", "A or B", "A, B or C", "A, B, C or 2 more" ("and" for Total). */
export function habitList(names: readonly string[], joiner: 'or' | 'and'): string {
  if (names.length <= 1) return names[0] ?? '';
  if (names.length === 2) return `${names[0]} ${joiner} ${names[1]}`;
  if (names.length === 3) return `${names[0]}, ${names[1]} ${joiner} ${names[2]}`;
  return `${names.slice(0, 3).join(', ')} ${joiner} ${names.length - 3} more`;
}

const NOTHING =
  'Nothing feeds this goal yet, so nothing will count. Tick a habit above, or link one later from its editor.';
const NOTHING_MIXED = 'Nothing counts towards this goal yet. Tick a habit or add a project.';
const NO_END_MIXED = 'Give an end date to see how its habits count.';
const PASSED =
  'The end date has passed, so nothing more will count. Move it, or leave it to keep the goal as it ended.';
const DAY = (d: LocalDate) => fromLocalDate(d).toLocaleDateString('en-GB', { weekday: 'long' });
const spareText = (n: number) =>
  n === 0
    ? 'every week has to count'
    : n < 0
      ? `${plural(-n, 'week', 'weeks')} short`
      : `${plural(n, 'week', 'weeks')} to spare`;

/**
 * The editor's "This goal" read-back (requests #89 to #92): what counts, the dates, the Aim, then at
 * most a cut-week line and a last warning line. Dates that can't work leave the dates and the Aim out.
 */
export function readBack(i: GuideInput, names: readonly string[], unit: string): ReadBack {
  const f = guideFacts(i);
  const cons = i.type === 'consistency';
  const list = habitList(names, cons ? 'or' : 'and');
  const bad = !!i.datesBad || (!!i.starts && !!i.ends && i.starts > i.ends);
  const start = i.starts;
  const end = i.ends;
  const span = start && end ? `${DATE(start)} to ${DATE(end)}` : '';

  let lead: string;
  if (names.length === 0) lead = NOTHING;
  else if (cons) lead = `A week counts when ${list} hits its weekly target.`;
  else {
    let range = '';
    if (!bad) {
      const from = start ? DATE(start) : i.editing ? 'the day it was linked' : 'today';
      range = `, from ${from}${end ? ` to ${DATE(end)}` : ''}`;
    }
    lead = `Every tick of ${list} counts${range}.`;
  }

  let aim = '';
  let warn: string | null = null;
  if (!bad && i.target !== null) {
    const n = i.target;
    if (!cons) {
      const word = unit || (n === 1 ? 'tick' : 'ticks');
      if (!end) aim = ` Aim: ${num(n)} ${word}, no end date.`;
      else if (f.reached) aim = ` Aim: ${num(n)} ${word}; ${num(i.count)} counted already.`;
      else if (f.passed || f.pace === null) aim = ` Aim: ${num(n)} ${word}.`;
      else aim = ` Aim: ${num(n)} ${word}, about ${f.pace} a week${i.editing ? ' from now' : ''}.`;
      if (f.passed) warn = PASSED;
    } else if (!end) {
      aim = ` Aim: ${plural(n, 'week', 'weeks')}, no end date.`;
    } else if (start && f.weeks !== null) {
      if (f.spare! < 0)
        warn = `Aim: ${plural(n, 'week', 'weeks')}, but ${span} holds ${f.weeks === 1 ? '1 week' : num(f.weeks)}. Lower the target or move the end date.`;
      else if (f.weeks === 1)
        aim = ` Aim: the one week from ${DATE(start)} to ${DATE(end)}, so it has to count.`;
      else
        aim = ` Aim: ${num(n)} of the ${num(f.weeks)} weeks from ${span}: ${spareText(f.spare!)}.`;
    } else if (!start) {
      // No start date: the weeks run from this week.
      const heads = plural(n, 'week', 'weeks');
      if (f.reached) {
        aim = ` Aim: ${heads}; ${num(i.count)} counted already.`;
        if (f.passed) warn = PASSED;
      } else if (f.passed) {
        aim = ` Aim: ${heads}, to ${DATE(end)}.`;
        warn = PASSED;
      } else if (i.editing && i.count > 0 && f.left) {
        aim = ` Aim: ${heads}. ${num(i.count)} counted so far and ${plural(f.left.weeks, 'week', 'weeks')} left to ${DATE(end)}: ${spareText(f.left.spare)}.`;
      } else if (f.weeksFromNow !== null) {
        if (n > f.weeksFromNow)
          warn = `Aim: ${heads}, but this week to ${DATE(end)} holds ${f.weeksFromNow === 1 ? '1 week' : num(f.weeksFromNow)}. Lower the target or move the end date.`;
        else if (f.weeksFromNow === 1)
          aim = ` Aim: the one week from this week to ${DATE(end)}, so it has to count.`;
        else
          aim = ` Aim: ${num(n)} of the ${num(f.weeksFromNow)} weeks from this week to ${DATE(end)}: ${spareText(f.weeksFromNow - n)}.`;
      }
    }
  }

  const lines = [`${lead}${aim}`];
  if (cons && !bad) {
    if (f.firstCut && f.lastCut)
      lines.push(
        `The first week starts on a ${DAY(f.firstCut)} and the last ends on a ${DAY(f.lastCut)}, so each asks only for what fits in its days.`,
      );
    else if (f.firstCut)
      lines.push(
        `The first week starts on a ${DAY(f.firstCut)}, so it asks only for what fits in the days left.`,
      );
    else if (f.lastCut)
      lines.push(
        `The last week ends on a ${DAY(f.lastCut)}, so it asks only for what fits in the days up to then.`,
      );
  }
  if (warn) lines.push(warn);
  return { lines, warn: warn !== null };
}

export interface TypedGuide extends Omit<GuideInput, 'type'> {
  type: 'amount' | 'streak' | 'mixed';
  unit: string;
  /** Mixed: the weights as typed, one per item, in list order. */
  weights: readonly string[];
}

export interface GuideItem {
  name: string;
  kind: 'habit' | 'project';
}

/**
 * The editor's "This goal" read-back for Amount, Run and Mixed goals (request #168): what counts, the
 * dates, then the Aim. A date that can't work leaves the dates and the Aim out.
 */
export function readBackTyped(i: TypedGuide, items: readonly GuideItem[]): ReadBack {
  const f = guideFacts({ ...i, type: 'total' });
  const bad = !!i.datesBad || (!!i.starts && !!i.ends && i.starts > i.ends);
  const end = i.ends;
  const names = items.map((x) => x.name);
  if (items.length === 0)
    return { lines: [i.type === 'mixed' ? NOTHING_MIXED : NOTHING], warn: false };
  if (i.type === 'mixed' && !end) return { lines: [NO_END_MIXED], warn: false };

  let range = '';
  if (!bad) {
    const from = i.starts ? DATE(i.starts) : i.editing ? 'the day it was linked' : 'today';
    range = `, from ${from}${end ? ` to ${DATE(end)}` : ', with no end date'}`;
  }

  let lead: string;
  if (i.type === 'amount') {
    lead = `Every ${i.unit} logged by ${habitList(names, 'or')} counts${range}.`;
  } else if (i.type === 'streak') {
    lead =
      names.length === 1
        ? `A day joins the run when ${names[0]} is done on a day it’s due${range}.`
        : `A day joins the run when ${habitList(names, 'and')} are each done on the days they’re due${range}.`;
  } else {
    const shown =
      items.length > 3
        ? `${names.slice(0, 2).join(', ')} and ${items.length - 2} more`
        : items.length === 1
          ? possessive(items[0]!)
          : items.length === 2
            ? `${possessive(items[0]!)} and ${possessive(items[1]!)}`
            : `${possessive(items[0]!)}, ${possessive(items[1]!)} and ${possessive(items[2]!)}`;
    const ws = i.weights.map((w) => w.trim());
    const ok = ws.length === items.length && ws.every((w) => /^\d+$/.test(w));
    const equal = ok && ws.every((w) => w === ws[0]);
    const weighted = !ok
      ? ''
      : equal
        ? ', equally'
        : `, weighted ${ws.length > 1 ? `${ws.slice(0, -1).join(', ')} and ${ws[ws.length - 1]}` : ws[0]}`;
    lead = `${shown} count${weighted}${range}.`;
  }

  let aim = '';
  let warn: string | null = null;
  if (i.type === 'mixed') aim = ' Aim: 100%.';
  else if (!bad && i.target !== null) {
    const n = i.target;
    if (i.type === 'streak') aim = ` Aim: ${plural(n, 'day', 'days')} in a row.`;
    else {
      const head = ` Aim: ${num(n)} ${i.unit}`;
      if (!end) aim = `${head}.`;
      else if (f.reached) aim = `${head}; ${num(i.count)} counted already.`;
      else if (f.passed || f.pace === null) aim = `${head}.`;
      else aim = `${head}, about ${f.pace} ${i.unit} a week${i.editing ? ' from now' : ''}.`;
      if (f.passed) warn = PASSED;
    }
  }
  const lines = [`${lead}${aim}`];
  if (warn) lines.push(warn);
  return { lines, warn: warn !== null };
}

const possessive = (x: GuideItem) => `${x.name}’s ${x.kind === 'project' ? 'tasks' : 'due days'}`;
