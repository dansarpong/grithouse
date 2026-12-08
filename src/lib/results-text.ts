import type { GoalShift, WeekResults } from '../core/results';
import { moodWord } from './mood';

/** "This week", "Last week", "3 weeks ago". */
export function weekTitle(ago: number): string {
  return ago <= 0 ? 'This week' : ago === 1 ? 'Last week' : `${ago} weeks ago`;
}

/** "Workout", "Workout and Stretch", "Workout, Stretch and Run". */
export function joinNames(names: readonly string[]): string {
  return names.length < 2
    ? (names[0] ?? '')
    : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

const MAX_SHIFTS = 3;

/** One sentence per goal moved, at most three, then "2 more goals moved." */
export function shiftSentences(shifts: readonly GoalShift[]): string[] {
  const out = shifts
    .slice(0, MAX_SHIFTS)
    .map((s) => `${joinNames(s.habits)} moved ${s.goal} from ${s.from} to ${s.to}.`);
  const more = shifts.length - MAX_SHIFTS;
  if (more > 0) out.push(`${more} more ${more === 1 ? 'goal' : 'goals'} moved.`);
  return out;
}

/** The summary block: its label, the count's tail and the goal sentences. */
export function summaryText(r: WeekResults): { label: string; sentence: string } {
  const linked = r.linked > 0;
  const total = linked ? r.linked : r.rows.length;
  const hit = linked ? r.linkedHit : r.rows.filter((x) => x.hit).length;
  const label = !linked ? 'Your week' : hit === total ? 'A goal-consistent week' : 'Linked habits';
  const tail = `${linked ? 'linked ' : ''}${total === 1 ? 'habit hit its' : 'habits hit their'} weekly target.`;
  return { label, sentence: [tail, ...(linked ? shiftSentences(r.shifts) : [])].join(' ') };
}

/** "Average 3.8 (Good)." or "No mood logged this week." */
export function moodNote(r: Pick<WeekResults, 'moodAverage' | 'moodNearest'>): string {
  return r.moodAverage === null || r.moodNearest === null
    ? 'No mood logged this week.'
    : `Average ${r.moodAverage} (${moodWord(r.moodNearest)}).`;
}
