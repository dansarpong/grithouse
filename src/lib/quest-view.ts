import { nextWeek, type LocalDate, type WeekRule } from '../core';
import { closestQuest, openQuestWeeks, questShare, type Quest } from '../core/quests';
import { weekdayName } from './dates';
import { partText, questTitle } from './progress-text';

export interface QuestView {
  quest: Quest;
  title: string;
  done: boolean;
  xp: number;
  /** Parts as rows, at most three, with how many more there are. */
  rows: { name: string; right: string; pct: number; done: boolean }[];
  more: number;
  note: string;
}

/** One quest as a card reads it (P2-QuestStates c, d). */
export function viewOf(q: Quest, finished: ReadonlySet<string>): QuestView {
  const done = finished.has(q.ref) || q.met;
  const cant = !done && q.parts.some((p) => p.cant);
  return {
    quest: q,
    title: questTitle(q),
    done,
    xp: q.xp,
    rows: q.parts.slice(0, 3).map((p) => ({
      ...partText(p),
      pct: p.of === 0 ? 0 : Math.round((Math.min(p.done, p.of) / p.of) * 100),
      done: p.done >= p.of,
    })),
    more: q.parts.length > 3 ? q.parts.length - 3 : 0,
    note:
      q.ended && !done
        ? q.goneDeleted
          ? '' // no wording for a deleted habit yet (request #210)
          : 'Ended: its habit was archived.'
        : cant
          ? 'Can’t be finished this week. It costs nothing.'
          : '',
  };
}

export interface QuestPage {
  week: LocalDate;
  /** This week's cards: ended ones go once the week is over. */
  cards: QuestView[];
  /** Earlier weeks' quests while their windows are open, newest first; empty weeks are left out. */
  earlier: { week: LocalDate; cards: QuestView[] }[];
  /** Done of this week's, for the More row and the Today card. */
  doneCount: number;
  total: number;
  /** Which words an empty page reads. */
  empty: 'first' | 'none' | null;
  firstDay: string;
}

export interface QuestPageInput {
  today: LocalDate;
  week: LocalDate;
  quests: (week: LocalDate) => Quest[];
  finished: ReadonlySet<string>;
  /** The earliest day any habit began, or null with no habit. */
  firstHabitDay: LocalDate | null;
  weekStart?: WeekRule;
}

export function questPage(i: QuestPageInput): QuestPage {
  const weeks = openQuestWeeks(i.today, i.week, i.weekStart);
  const cards = i.quests(i.week).map((q) => viewOf(q, i.finished));
  const earlier = weeks
    .slice(0, -1)
    .reverse()
    .map((w) => ({
      week: w,
      cards: i
        .quests(w)
        .filter((q) => !q.ended)
        .map((q) => viewOf(q, i.finished)),
    }))
    .filter((w) => w.cards.length > 0);
  const empty =
    cards.length > 0
      ? null
      : i.firstHabitDay !== null && i.firstHabitDay >= i.week
        ? 'first'
        : 'none';
  return {
    week: i.week,
    cards,
    earlier,
    doneCount: cards.filter((c) => c.done).length,
    total: cards.length,
    empty,
    firstDay: weekdayName(nextWeek(i.week, i.weekStart)),
  };
}

/** The Today card (Full): the unfinished quest closest to done, with its share and the week's count. */
export function todayCard(
  page: QuestPage,
): { view: QuestView; done: number; of: number; doneCount: number; total: number } | null {
  const best = closestQuest(
    page.cards.map((c) => ({ ...c, parts: c.quest.parts, ended: c.quest.ended })),
  );
  if (!best) return null;
  const { done, of } = questShare(best.quest);
  return { view: best, done, of, doneCount: page.doneCount, total: page.total };
}
