import {
  createAppendOnly,
  localDateOf,
  settingsId,
  taskXpEntries,
  targetOn,
  tickEvents,
  type ActivityEvent,
  type Checkin,
  type WeekRule,
  type LocalDate,
  type RecordContext,
  type Task,
} from '../core';
import type { AchievementHabit } from '../core/achievements';
import { freezeState } from '../core/freezes';
import { weekRuleOf } from '../core/prefs';
import type { QuestHabit } from '../core/quests';
import { archivedOn } from '../lib/archived';
import type { GritDb } from './schema';
import { appendRecord } from './write';

const SEEN_KEY = 'achievements_seen';

/** Everything achievements and quests are derived from: read in one transaction. */
export interface ProgressData {
  userId: string;
  weekStart: WeekRule;
  journalOn: boolean;
  habits: (QuestHabit & AchievementHabit)[];
  areas: { id: string; name: string }[];
  /** Every check-in as a tick (an amount habit's day is done at its target). */
  ticks: Checkin[];
  covered: ReadonlySet<LocalDate>;
  linkDates: LocalDate[];
  goalsAchieved: { id: string; on: LocalDate }[];
  reviewDates: LocalDate[];
  taskDates: LocalDate[];
  tasks: Pick<Task, 'created_hlc' | 'completed_on' | 'deleted_at' | 'status'>[];
  journalDates: LocalDate[];
  moodDays: Set<LocalDate>;
  /** Achievements already unlocked, with the day each was earned. */
  unlocked: Map<string, LocalDate>;
  /** Quests already finished (`ref_id`s). */
  finished: Set<string>;
}

export async function loadProgress(db: GritDb, userId: string): Promise<ProgressData> {
  return db.transaction(
    'r',
    [
      db.habit,
      db.habit_schedule,
      db.checkin,
      db.area,
      db.habit_goal_link,
      db.freeze_event,
      db.activity_event,
      db.mood_checkin,
      db.task,
      db.user_settings,
    ],
    async () => {
      const [habits, schedules, checkins, areas, links, freezes, events, moods, tasks, row] =
        await Promise.all([
          db.habit.toArray(),
          db.habit_schedule.filter((s) => !s.deleted_at).toArray(),
          db.checkin.filter((c) => !c.deleted_at).toArray(),
          db.area.filter((a) => !a.deleted_at).toArray(),
          db.habit_goal_link.filter((l) => !l.deleted_at).toArray(),
          db.freeze_event.filter((e) => !e.deleted_at).toArray(),
          db.activity_event.filter((e) => !e.deleted_at).toArray(),
          db.mood_checkin.filter((m) => !m.deleted_at && m.mood !== null).toArray(),
          db.task.filter((t) => !t.deleted_at).toArray(),
          db.user_settings.get(settingsId(userId)),
        ]);
      const byHabit = new Map<string, typeof schedules>();
      for (const s of schedules) byHabit.set(s.habit_id, [...(byHabit.get(s.habit_id) ?? []), s]);
      const amount = new Set(habits.filter((h) => h.kind === 'quantity').map((h) => h.id));
      const ticks = tickEvents(
        (id) => amount.has(id),
        (id, date) => targetOn(byHabit.get(id) ?? [], date),
        checkins,
      );
      const kind = (k: ActivityEvent['kind']) => events.filter((e) => e.kind === k);
      const live = row && !row.deleted_at ? row : null;
      return {
        userId,
        weekStart: weekRuleOf(live?.week_start, live?.prefs),
        journalOn: !!live?.journal_key,
        habits: habits.map((h) => {
          const deletedOn = h.deleted_at ? localDateOf(new Date(h.deleted_at)) : null;
          const archived = archivedOn(h);
          return {
            id: h.id,
            name: h.name,
            area_id: h.area_id,
            schedules: byHabit.get(h.id) ?? [],
            archivedOn: archived,
            deletedOn,
            goneOn:
              [archived, deletedOn].filter((d): d is LocalDate => d !== null).sort()[0] ?? null,
          };
        }),
        areas: areas.map((a) => ({ id: a.id, name: a.name })),
        ticks,
        covered: freezeState(freezes).covered,
        linkDates: links.map((l) => l.linked_on),
        goalsAchieved: kind('goal_achieved').map((e) => ({ id: e.ref_id, on: e.local_date })),
        reviewDates: kind('results_viewed').map((e) => e.local_date),
        taskDates: taskXpEntries(kind('task_completed')).map((e) => e.day),
        tasks,
        journalDates: [...new Set(kind('journal_entry').map((e) => e.local_date))],
        moodDays: new Set(moods.map((m) => m.local_date)),
        unlocked: new Map(kind('achievement_unlocked').map((e) => [e.ref_id, e.local_date])),
        finished: new Set(kind('quest_completed').map((e) => e.ref_id)),
      };
    },
  );
}

/**
 * Record unlocks and finished quests: one `activity_event` per (kind, ref_id), never removed. Answers
 * the ones this call wrote, so another tab or a device that wrote first announces nothing twice.
 */
export async function recordProgress(
  db: GritDb,
  ctx: RecordContext,
  today: LocalDate,
  unlocks: readonly { key: string; on: LocalDate }[],
  quests: readonly string[],
): Promise<{ unlocked: string[]; finished: string[] }> {
  return db.transaction('rw', [db.activity_event, db.outbox, db.meta], async () => {
    const wrote = { unlocked: [] as string[], finished: [] as string[] };
    const write = async (kind: ActivityEvent['kind'], ref: string, day: LocalDate) => {
      const had = await db.activity_event.where('[kind+ref_id]').equals([kind, ref]).count();
      if (had > 0) return false;
      await appendRecord(db, ctx, 'activity_event', () =>
        createAppendOnly<ActivityEvent>(ctx, { kind, local_date: day, ref_id: ref }),
      );
      return true;
    };
    for (const u of unlocks)
      if (await write('achievement_unlocked', u.key, u.on)) wrote.unlocked.push(u.key);
    for (const ref of quests)
      if (await write('quest_completed', ref, today)) wrote.finished.push(ref);
    return wrote;
  });
}

export async function readSeen(db: GritDb): Promise<string[]> {
  const v = (await db.meta.get(SEEN_KEY))?.value;
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}

/** The Achievements page has shown these on this device: their "New" clears. */
export async function markSeen(db: GritDb, keys: readonly string[]): Promise<void> {
  await db.transaction('rw', db.meta, async () => {
    const cur = await readSeen(db);
    const next = [...new Set([...cur, ...keys])];
    if (next.length !== cur.length) await db.meta.put({ key: SEEN_KEY, value: next });
  });
}
