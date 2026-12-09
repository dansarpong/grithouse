import { shortWeekday, weekdayDayMonth, weekdayName } from './dates';

const NUMBER_WORDS = ['No', 'One', 'Two', 'Three'];

/** "1 freeze", "2 freezes", "0 freezes". */
export function freezeCount(n: number): string {
  return `${n} ${n === 1 ? 'freeze' : 'freezes'}`;
}

/** "Mon", "Mon and Tue", "Mon, Tue and Wed": a list in the voice of the boards. */
export function joinList(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** The habits the sheet names: two by name, then "and N more". */
export function namesText(names: readonly string[]): string {
  if (names.length <= 2) return joinList(names);
  return `${names[0]}, ${names[1]} and ${names.length - 2} more`;
}

export function promptText(day: string, balance: number): string {
  return `${weekdayName(day)} had habits left to do. A freeze can cover it. You have ${balance}.`;
}

/** The banner after an offline merge gave spends back (P2-FreezeStates 08). */
export function reversedText(days: readonly string[]): string {
  const sorted = [...days].sort();
  const head = 'Your freeze balance changed after syncing. ';
  if (sorted.length >= 4) return `${head}Freezes spent on ${sorted.length} days were undone.`;
  const n = NUMBER_WORDS[sorted.length]!;
  const noun = sorted.length === 1 ? 'freeze' : 'freezes';
  return `${head}${n} ${noun} spent on ${joinList(sorted.map(shortWeekday))} ${sorted.length === 1 ? 'was' : 'were'} undone.`;
}

/** Results: "Fri 4 Dec was covered by a freeze." (oldest first for several). */
export function resultsCoveredLine(days: readonly string[]): string {
  const sorted = [...days].sort();
  const list = joinList(sorted.map(weekdayDayMonth));
  return sorted.length === 1
    ? `${list} was covered by a freeze.`
    : `${list} were covered by freezes.`;
}

/** The area page: "Fri was covered by a freeze, so it isn’t asked this week." */
export function areaCoveredLine(days: readonly string[]): string {
  const sorted = [...days].sort();
  const list = joinList(sorted.map(shortWeekday));
  return sorted.length === 1
    ? `${list} was covered by a freeze, so it isn’t asked this week.`
    : `${list} were covered by freezes, so they aren’t asked this week.`;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** An area row's subline: "4 habits · 1 goal", "2 habits", "1 goal", "Nothing in it yet". */
export function areaSubline(habits: number, goals: number): string {
  const parts = [
    habits > 0 ? plural(habits, 'habit', 'habits') : '',
    goals > 0 ? plural(goals, 'goal', 'goals') : '',
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : 'Nothing in it yet';
}

/** The delete sheet's body: what stays, with no area until it is restored. */
export function areaDeleteText(habits: number, goals: number): string {
  const restore = 'You can restore it from Recently deleted for 30 days.';
  if (habits === 0 && goals === 0) return `Nothing is in it. ${restore}`;
  const what = [
    habits > 0 ? plural(habits, 'habit', 'habits') : '',
    goals > 0 ? plural(goals, 'goal', 'goals') : '',
  ]
    .filter(Boolean)
    .join(' and ');
  const verb = habits + goals === 1 || (habits === 1 && goals === 0) ? 'stays' : 'stay';
  return `Its ${what} ${habits > 0 && goals > 0 ? 'stay' : verb}, with no area until you restore it. ${restore}`;
}

/** A ring's accessible name: "Health, 80 percent this week" or "Health, nothing due this week". */
export function ringName(name: string, score: number | null): string {
  return score === null ? `${name}, nothing due this week` : `${name} ${score}% this week`;
}
