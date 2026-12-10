export function shortDate(d: Date): string {
  return d
    .toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
    .replace(',', '');
}

export function longDate(d: Date): string {
  return d
    .toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
    .replace(',', '');
}

/** "30 Nov – 6 Dec": the Monday to Sunday week containing `d`. */
export function weekRange(d: Date): string {
  const monday = new Date(d);
  monday.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const f = (x: Date) => x.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return `${f(monday)} – ${f(sunday)}`;
}

/** A stored `YYYY-MM-DD` as a Date at local noon, safe from daylight-saving shifts. */
export function fromLocalDate(date: string): Date {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d, 12);
}

/** "Thursday" */
export function weekdayName(date: string): string {
  return fromLocalDate(date).toLocaleDateString('en-GB', { weekday: 'long' });
}

/** "Thursday 3 Dec": the past-day banner and footnote. A no-break space keeps "3 Dec" together. */
export function dayWithMonth(date: string): string {
  return fromLocalDate(date)
    .toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })
    .replace(',', '')
    .replace(/(\d+) /, '$1\u00A0');
}

/** "Thu 3 December": the week strip's accessible name. */
export function stripName(date: string): string {
  return fromLocalDate(date)
    .toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long' })
    .replace(',', '');
}

/** "28 Feb 2027": a goal's dates in lists. */
export function mediumDate(date: string): string {
  return fromLocalDate(date).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** "Sunday 28 February 2027": a goal's end date in the rule sentence. */
export function fullDate(date: string): string {
  return fromLocalDate(date)
    .toLocaleDateString('en-GB', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
    .replace(',', '');
}

/** "12 Oct": a chart label. */
export function dayMonth(date: string): string {
  const d = fromLocalDate(date);
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
}

/** Three letters whatever the browser's locale data says ("Sept" in some). */
export const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/**
 * "23 – 29 November" for a week inside one month, "30 November – 6 December" across two. A year is
 * added when either end is outside `today`'s year: "29 December 2025 – 4 January 2026".
 */
export function weekLabel(first: string, last: string, today?: string): string {
  const a = fromLocalDate(first);
  const b = fromLocalDate(last);
  const year = today === undefined ? null : Number(today.slice(0, 4));
  const withYear = year !== null && (a.getFullYear() !== year || b.getFullYear() !== year);
  const month = (d: Date) => d.toLocaleDateString('en-GB', { month: 'long' });
  if (a.getFullYear() !== b.getFullYear())
    return `${a.getDate()} ${month(a)} ${a.getFullYear()} – ${b.getDate()} ${month(b)} ${b.getFullYear()}`;
  const tail = withYear ? ` ${b.getFullYear()}` : '';
  return a.getMonth() === b.getMonth()
    ? `${a.getDate()} – ${b.getDate()} ${month(b)}${tail}`
    : `${a.getDate()} ${month(a)} – ${b.getDate()} ${month(b)}${tail}`;
}

/** The ISO week number of a date. */
export function isoWeek(d: Date): number {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const start = Date.UTC(t.getUTCFullYear(), 0, 1);
  return Math.ceil(((t.getTime() - start) / 86_400_000 + 1) / 7);
}

/** "Tue": a covered day in a short list. */
export function shortWeekday(date: string): string {
  return fromLocalDate(date).toLocaleDateString('en-GB', { weekday: 'short' });
}

/** "Fri 4 Dec": a covered day on Results. */
export function weekdayDayMonth(date: string): string {
  return fromLocalDate(date)
    .toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
    .replace(',', '');
}

/** Milliseconds from `now` to the next local midnight (50 ms past it so the clock has turned; at least one second, so a timer re-armed at the boundary can't spin). */
export function msUntilMidnight(nowMs: number): number {
  const now = new Date(nowMs);
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return Math.max(1000, next.getTime() - now.getTime() + 50);
}
