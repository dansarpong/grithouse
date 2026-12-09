import { fmt } from './num';
/** What the level-up sentence is built from. */
export interface LevelUp {
  xp: number;
  ticks: number;
  weeks: number;
  moods: number;
  reviews: number;
  quests: number;
  /** Days from the first XP to today, both counted. */
  days: number;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "61 ticks, 4 weekly targets and 9 mood check-ins": the parts that earned XP, a zero left out. */
export function xpParts(
  u: Pick<LevelUp, 'ticks' | 'weeks' | 'moods' | 'reviews' | 'quests'>,
): string {
  const parts = [
    u.ticks > 0 ? plural(u.ticks, 'tick') : '',
    u.weeks > 0 ? plural(u.weeks, 'weekly target') : '',
    u.moods > 0 ? plural(u.moods, 'mood check-in') : '',
    u.reviews > 0 ? plural(u.reviews, 'weekly review') : '',
    u.quests > 0 ? plural(u.quests, 'quest') : '',
  ].filter(Boolean);
  return parts.length < 2
    ? (parts[0] ?? '')
    : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/** The level-up screen's sentence (P1-LevelUpStates). */
export function levelUpSentence(u: LevelUp): string {
  const span = u.days <= 1 ? ', all today' : ` over ${u.days} days`;
  return `${fmt(u.xp)} XP. It came from ${xpParts(u)}${span}. XP never goes down.`;
}
