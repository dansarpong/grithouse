import { guideFacts, type GuideInput } from '../core/goal-guide';
import type { LocalDate } from '../core';
import { fromLocalDate } from './dates';

export interface ReadBack {
  /** The sentence, then any further lines. */
  lines: string[];
  /** The last line is the warning (the alert icon); it never blocks Save. */
  warn: boolean;
}

const MONTH = (d: LocalDate, year: boolean, weekday = false) =>
  fromLocalDate(d)
    .toLocaleDateString('en-GB', {
      weekday: weekday ? 'long' : undefined,
      day: 'numeric',
      month: 'long',
      year: year ? 'numeric' : undefined,
    })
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
const cutTail = 'so it asks only for what fits in the days left.';

/**
 * The editor's "This goal" read-back (request #89). Parts with no design yet are left out: a Total
 * start date, a Consistency end date without a start, dates in the wrong order, a pace with no
 * weeks left, a warning together with a cut week, and both ends cut at once.
 */
export function readBack(i: GuideInput, names: readonly string[], unit: string): ReadBack {
  const f = guideFacts(i);
  const year = (d: LocalDate | null) => (d ? d.slice(0, 4) !== i.today.slice(0, 4) : false);
  const cons = i.type === 'consistency';
  const list = habitList(names, cons ? 'or' : 'and');
  let lead: string;
  if (names.length === 0) lead = NOTHING;
  else if (cons) lead = `A week counts when ${list} hits its weekly target.`;
  else {
    let range = '';
    if (!i.starts)
      range = i.ends
        ? `, from ${i.editing ? 'the day it was linked' : 'today'} to ${MONTH(i.ends, year(i.ends), true)}`
        : `, from ${i.editing ? 'the day it was linked' : 'today'}`;
    lead = `Every tick of ${list} counts${range}.`;
  }
  if (i.target === null) return { lines: [lead], warn: false };

  if (!cons) {
    const word = unit || (i.target === 1 ? 'tick' : 'ticks');
    const tail = i.ends
      ? f.pace === null
        ? '.'
        : `, about ${f.pace} a week${i.editing ? ' from now' : ''}.`
      : ', no end date.';
    return { lines: [`${lead} Aim: ${num(i.target)} ${word}${tail}`], warn: false };
  }

  if (!i.ends)
    return {
      lines: [`${lead} Aim: ${plural(i.target, 'week', 'weeks')}, no end date.`],
      warn: false,
    };
  if (f.weeks === null || !i.starts) return { lines: [lead], warn: false };

  const both = year(i.starts) || year(i.ends);
  const span = `${MONTH(i.starts, both)} to ${MONTH(i.ends, both)}`;
  if (f.spare! < 0)
    return {
      lines: [
        lead,
        `Aim: ${plural(i.target, 'week', 'weeks')}, but ${span} holds ${num(f.weeks)}. Lower the target or move the end date.`,
      ],
      warn: true,
    };
  const spare =
    f.spare === 0 ? 'every week has to count' : `${plural(f.spare!, 'week', 'weeks')} to spare`;
  const lines = [
    `${lead} Aim: ${num(i.target)} of the ${num(f.weeks)} weeks from ${span}: ${spare}.`,
  ];
  const day = (d: LocalDate) => fromLocalDate(d).toLocaleDateString('en-GB', { weekday: 'long' });
  if (f.firstCut && !f.lastCut)
    lines.push(`The first week starts on a ${day(f.firstCut)}, ${cutTail}`);
  else if (f.lastCut && !f.firstCut)
    lines.push(`The last week ends on a ${day(f.lastCut)}, ${cutTail}`);
  return { lines, warn: false };
}
