import type { TrendBar, TrendRange } from '../core/trends';
import { share } from '../core/trends';
import { dayMonth, fromLocalDate, MONTHS_SHORT } from './dates';

const shortMonthYear = (date: string) => {
  const d = fromLocalDate(date);
  return `${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
};
const monthYear = (date: string) =>
  fromLocalDate(date).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

export type ChartKind = 'targets' | 'ticks' | 'mood';

const RANGE_WORDS: Record<TrendRange, string> = {
  weeks12: 'last 12 weeks',
  months6: 'last 6 months',
  year: 'last 12 months',
};

export const RANGE_LABELS: [TrendRange, string][] = [
  ['weeks12', '12 weeks'],
  ['months6', '6 months'],
  ['year', 'Year'],
];

export function chartTitle(kind: ChartKind, unit: 'week' | 'month'): string {
  if (kind === 'targets') return unit === 'week' ? 'Weekly targets hit' : 'Monthly targets hit';
  if (kind === 'ticks') return `Check-ins per ${unit}`;
  return `Mood, ${unit}ly average`;
}

const oneDecimal = (n: number) => n.toFixed(1);

/** What a bar's value reads as: "2 of 5", "63%", a count, an average. Null when the period has no value (a gap). */
export function valueOf(kind: ChartKind, b: TrendBar, unit: 'week' | 'month'): number | null {
  if (kind === 'ticks') return b.ticks;
  if (kind === 'mood') return b.mood;
  if (unit === 'month') return share(b);
  return b.due > 0 ? b.hit : null;
}

export function valueText(kind: ChartKind, b: TrendBar, unit: 'week' | 'month'): string {
  const v = valueOf(kind, b, unit);
  if (v === null) return kind === 'targets' ? 'Nothing due' : 'No mood logged';
  if (kind === 'targets') return unit === 'week' ? `${b.hit} of ${b.due}` : `${v}%`;
  return kind === 'mood' ? oneDecimal(v) : String(v);
}

export function periodLabel(b: TrendBar, unit: 'week' | 'month'): string {
  if (b.current) return unit === 'week' ? 'This week, so far' : 'This month, so far';
  return unit === 'week' ? `Week of ${dayMonth(b.first)}` : monthYear(b.first);
}

/** The line above a chart for the bar that was tapped. */
export function barLine(kind: ChartKind, b: TrendBar, unit: 'week' | 'month'): string {
  const v = valueText(kind, b, unit);
  const text =
    kind === 'ticks'
      ? `${v} ${b.ticks === 1 ? 'check-in' : 'check-ins'}`
      : kind === 'mood' && b.mood !== null
        ? `mood ${v}`
        : v;
  return `${periodLabel(b, unit)} · ${text}`;
}

/** The value column's heading in a chart's table. */
export const tableHead = (kind: ChartKind): string =>
  kind === 'targets' ? 'Targets hit' : kind === 'ticks' ? 'Check-ins' : 'Average mood';

/** "21 Sep" ("Jan 2026" in Year) and "This week, so far": the ends of the axis. */
export function axisEnds(bars: readonly TrendBar[], unit: 'week' | 'month'): [string, string] {
  return [
    unit === 'week' ? dayMonth(bars[0]!.first) : shortMonthYear(bars[0]!.first),
    unit === 'week' ? 'This week, so far' : 'This month, so far',
  ];
}

export function chartAlt(
  kind: ChartKind,
  bars: readonly TrendBar[],
  unit: 'week' | 'month',
  range: TrendRange,
): string {
  const values = bars.map((b) => valueOf(kind, b, unit));
  const real = values.filter((v): v is number => v !== null);
  const title = chartTitle(kind, unit);
  if (real.length === 0) return `${title}, ${RANGE_WORDS[range]}: nothing to show.`;
  const fmt = (v: number) =>
    kind === 'mood' ? oneDecimal(v) : kind === 'targets' && unit === 'month' ? `${v}%` : String(v);
  const max = Math.max(...bars.map((b) => b.due));
  const span = `between ${fmt(Math.min(...real))} and ${fmt(Math.max(...real))}${kind === 'targets' && unit === 'week' ? ` of ${max}` : ''}`;
  const now = values.at(-1);
  const current = now === null || now === undefined ? '' : `; this ${unit} ${fmt(now)} so far`;
  return `${title}, ${RANGE_WORDS[range]}: ${span}${current}.`;
}

/** The unit line beside a chart's title. */
export function unitLine(
  kind: ChartKind,
  bars: readonly TrendBar[],
  unit: 'week' | 'month',
  words: { first: string; last: string },
): string {
  if (kind === 'ticks') return 'ticks';
  if (kind === 'mood') return `${words.first} 1 – ${words.last} 5`;
  return unit === 'week' ? `of ${Math.max(...bars.map((b) => b.due))} habits` : '% of targets due';
}
