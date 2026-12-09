import {
  addDays,
  createAppendOnly,
  createRecord,
  diffLinks,
  isActive,
  MAP_FIELDS,
  setDeleted,
  updateRecord,
  type ActivityEvent,
  type Checkin,
  type Goal,
  type GoalStatus,
  type GoalType,
  type HabitGoalLink,
  type LinkLike,
  type LocalDate,
  type RecordContext,
} from '../core';
import type { GritDb } from './schema';
import type { HabitInput } from './habits';
import { appendRecord, writeRecord } from './write';

export interface GoalInput {
  name: string;
  type: GoalType;
  target: number;
  starts_on: LocalDate | null;
  ends_on: LocalDate | null;
  /** What one tick is ("workouts"), or what an Amount goal counts in ("min"); Total and Amount goals only. */
  unit?: string | null;
  /** The area (M10); absent on callers that don't edit it (kept as stored), null for no area. */
  area_id?: string | null;
  /** Mixed goals: each item's weight (whole numbers 0 to 100, rescaled), keyed by habit or project id. */
  weights?: Record<string, number>;
}

export interface GoalData {
  goals: Goal[];
  links: HabitGoalLink[];
  /** Check-ins of the linked habits from the earliest day a link covers: what progress is counted from. */
  checkins: Checkin[];
}

const MAX_NAME = 200;
export const MAX_UNIT = 30;
export const MAX_TARGET = 1_000_000;

const codePoints = (text: string) => [...text].length;

/** Mirrors the database checks, so a bad write fails here rather than stalling the sync queue. */
const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const MIN_DATE = '2000-01-01';
export const MAX_DATE = '9999-12-31';
export const isRealDate = (d: string) => {
  if (!DATE.test(d)) return false;
  const t = Date.parse(`${d}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d;
};
const badDate = (d: string | null) =>
  d !== null && (!DATE.test(d) || d < MIN_DATE || d > MAX_DATE || !isRealDate(d));

function assertValid(input: GoalInput): void {
  if (badDate(input.starts_on) || badDate(input.ends_on))
    throw new RangeError('The dates are outside 2000 to 9999');
  if (codePoints(input.name) > MAX_NAME) throw new RangeError('The name is too long');
  if (input.unit && codePoints(input.unit) > MAX_UNIT) throw new RangeError('The unit is too long');
  if (!Number.isInteger(input.target) || input.target < 1 || input.target > MAX_TARGET)
    throw new RangeError('The target is a whole number from 1 up');
  if (input.type === 'amount' && !input.unit?.trim())
    throw new RangeError('An Amount goal needs its unit');
  if (input.type === 'mixed') {
    if (!input.ends_on) throw new RangeError('A Mixed goal needs an end date');
    if (Object.values(input.weights ?? {}).some((w) => !Number.isInteger(w) || w < 0 || w > 100))
      throw new RangeError('A weight is a whole number from 0 to 100');
  }
  if (input.starts_on && input.ends_on && input.ends_on < input.starts_on)
    throw new RangeError('The goal ends before it starts');
}

const GOAL_TABLES = (db: GritDb) => [
  db.goal,
  db.habit_goal_link,
  db.habit,
  db.activity_event,
  db.outbox,
  db.meta,
];

/** Read what Today and Goals need: live goals, their links, and the check-ins progress is counted from. */
export async function loadGoalData(db: GritDb, today: LocalDate): Promise<GoalData> {
  return db.transaction('r', [db.goal, db.habit_goal_link, db.habit, db.checkin], async () => {
    const goals = await db.goal.filter((g) => !g.deleted_at).toArray();
    const liveGoals = new Set(goals.map((g) => g.id));
    const habits = new Set(
      (await db.habit.filter((h) => !h.deleted_at).toArray()).map((h) => h.id),
    );
    const links = (await db.habit_goal_link.filter((l) => !l.deleted_at).toArray()).filter(
      (l) => liveGoals.has(l.goal_id) && habits.has(l.habit_id),
    );
    const from = links.reduce((a, l) => (l.linked_on < a ? l.linked_on : a), addDays(today, 1));
    const linked = new Set(links.map((l) => l.habit_id));
    const checkins =
      links.length === 0
        ? []
        : await db.checkin
            .where('local_date')
            .aboveOrEqual(from)
            .filter((c) => !c.deleted_at && linked.has(c.habit_id))
            .toArray();
    return { goals, links, checkins };
  });
}

/** Goals deleted inside their 30 days, most recently deleted first (Recently deleted). */
export async function loadDeletedGoals(db: GritDb): Promise<Goal[]> {
  const gone = await db.goal.where('deleted_at').above('').toArray();
  return gone.sort((a, b) => (a.deleted_at! < b.deleted_at! ? 1 : -1));
}

const body = (input: GoalInput) => ({
  name: input.name,
  type: input.type,
  target: input.target,
  starts_on: input.starts_on,
  ends_on: input.ends_on,
  unit: input.type === 'total' || input.type === 'amount' ? input.unit?.trim() || null : null,
});

/** A new goal and the habits that feed it (links from `today`), saved together. */
export async function createGoal(
  db: GritDb,
  ctx: RecordContext,
  input: GoalInput,
  habitIds: readonly string[],
  today: LocalDate,
): Promise<{ goal: Goal; links: HabitGoalLink[] }> {
  assertValid(input);
  return db.transaction('rw', GOAL_TABLES(db), async () => {
    const goal = await writeRecord(db, ctx, 'goal', () => {
      const record = createRecord<Goal>(ctx, {
        ...body(input),
        area_id: input.area_id ?? null,
        status: 'not_started',
        achieved_on: null,
        weights: input.type === 'mixed' ? { ...input.weights } : {},
      });
      return { record, fields: Object.keys(record.field_hlc) };
    });
    const links: HabitGoalLink[] = [];
    for (const habitId of new Set(habitIds))
      links.push(await openLink(db, ctx, habitId, goal.id, today));
    return { goal, links };
  });
}

/** Edit a goal. Names, targets and dates are per-field edits, so two devices' edits both survive. */
export async function updateGoal(
  db: GritDb,
  ctx: RecordContext,
  goalId: string,
  input: GoalInput,
): Promise<Goal | null> {
  assertValid(input);
  return db.transaction('rw', GOAL_TABLES(db), async () => {
    const current = await db.goal.get(goalId);
    if (!current || current.deleted_at) return null;
    return writeRecord(db, ctx, 'goal', () =>
      updateRecord(
        ctx,
        current,
        {
          ...body(input),
          ...(input.area_id !== undefined ? { area_id: input.area_id } : {}),
          ...(input.type === 'mixed' ? { weights: input.weights ?? {} } : {}),
        },
        { maps: MAP_FIELDS.goal },
      ),
    );
  });
}

async function openLink(
  db: GritDb,
  ctx: RecordContext,
  habitId: string,
  goalId: string,
  today: LocalDate,
): Promise<HabitGoalLink> {
  return writeRecord(db, ctx, 'habit_goal_link', () => {
    const record = createRecord<HabitGoalLink>(ctx, {
      habit_id: habitId,
      goal_id: goalId,
      weight: 1,
      linked_on: today,
      unlinked_on: null,
    });
    return { record, fields: Object.keys(record.field_hlc) };
  });
}

/**
 * Make the habits feeding a goal exactly `habitIds`: new ones are linked from today, ones taken
 * off are closed from today (the link keeps what it counted). Returns every link row written.
 */
export async function setGoalHabits(
  db: GritDb,
  ctx: RecordContext,
  goalId: string,
  habitIds: readonly string[],
  today: LocalDate,
): Promise<HabitGoalLink[]> {
  return db.transaction('rw', GOAL_TABLES(db), async () => {
    const goal = await db.goal.get(goalId);
    if (!goal || goal.deleted_at) return [];
    const existing = await db.habit_goal_link.where('goal_id').equals(goalId).toArray();
    const habits = await db.habit.bulkGet(existing.map((l) => l.habit_id));
    const visible = new Set(
      habits.filter((h) => h && !h.deleted_at && !h.archived).map((h) => h!.id),
    );
    return applyDiff(
      db,
      ctx,
      existing,
      diffLinks(
        existing,
        habitIds,
        (l: LinkLike) => l.habit_id,
        today,
        (l) => visible.has(l.habit_id),
      ),
      (habitId) => [habitId, goalId],
      today,
    );
  });
}

/**
 * An archived habit's Unarchive: its edits, a schedule version effective today, its links and the
 * return to Today in one transaction, so a failure leaves nothing half done.
 */
export async function unarchiveHabit(
  db: GritDb,
  ctx: RecordContext,
  habitId: string,
  input: HabitInput,
  goalIds: readonly string[],
  today: LocalDate,
): Promise<Awaited<ReturnType<typeof import('./habit-write').updateHabit>>> {
  const { updateHabit } = await import('./habit-write');
  return db.transaction('rw', [...GOAL_TABLES(db), db.habit_schedule, db.checkin], async () => {
    const res = await updateHabit(db, ctx, habitId, input, today, true);
    if (res) await setHabitGoals(db, ctx, habitId, goalIds, today);
    return res;
  });
}

/** The same from the habit's side: the goals a habit feeds become exactly `goalIds`. */
export async function setHabitGoals(
  db: GritDb,
  ctx: RecordContext,
  habitId: string,
  goalIds: readonly string[],
  today: LocalDate,
): Promise<HabitGoalLink[]> {
  return db.transaction('rw', GOAL_TABLES(db), async () => {
    const habit = await db.habit.get(habitId);
    if (!habit || habit.deleted_at) return [];
    const existing = await db.habit_goal_link.where('habit_id').equals(habitId).toArray();
    const goals = await db.goal.bulkGet(existing.map((l) => l.goal_id));
    const open = new Set(goals.filter((g) => g && isActive(g)).map((g) => g!.id));
    return applyDiff(
      db,
      ctx,
      existing,
      diffLinks(
        existing,
        goalIds,
        (l: LinkLike) => l.goal_id,
        today,
        (l) => open.has(l.goal_id),
      ),
      (goalId) => [habitId, goalId],
      today,
    );
  });
}

async function applyDiff(
  db: GritDb,
  ctx: RecordContext,
  existing: readonly HabitGoalLink[],
  change: { add: string[]; close: string[] },
  ids: (key: string) => [string, string],
  today: LocalDate,
): Promise<HabitGoalLink[]> {
  const written: HabitGoalLink[] = [];
  for (const id of change.close) {
    const current = existing.find((l) => l.id === id)!;
    written.push(
      await writeRecord(db, ctx, 'habit_goal_link', () =>
        updateRecord(ctx, current, { unlinked_on: today }),
      ),
    );
  }
  for (const key of change.add) {
    const [habitId, goalId] = ids(key);
    written.push(await openLink(db, ctx, habitId, goalId, today));
  }
  return written;
}

/**
 * Mark a goal achieved (with the day and one `goal_achieved` activity event, recorded once per
 * goal however many devices or taps), dropped (also with the day), or open again. Status and the
 * closing day share one stamp, so they travel and merge as a pair. A status already set changes
 * nothing, so two devices never diverge on the day.
 */
export async function setGoalStatus(
  db: GritDb,
  ctx: RecordContext,
  goalId: string,
  status: Extract<GoalStatus, 'achieved' | 'dropped' | 'in_progress'>,
  today: LocalDate,
): Promise<Goal | null> {
  return db.transaction('rw', GOAL_TABLES(db), async () => {
    const current = await db.goal.get(goalId);
    if (!current || current.deleted_at) return null;
    const closed = current.status === 'achieved' || current.status === 'dropped';
    if (status === 'in_progress' ? !closed : current.status === status) return current;
    const goal = await writeRecord(db, ctx, 'goal', () =>
      updateRecord(ctx, current, {
        status,
        achieved_on: status === 'in_progress' ? null : today,
      }),
    );
    if (status === 'achieved') {
      const had = await db.activity_event
        .where('[kind+ref_id]')
        .equals(['goal_achieved', goalId])
        .count();
      if (had === 0)
        await appendRecord(db, ctx, 'activity_event', () =>
          createAppendOnly<ActivityEvent>(ctx, {
            kind: 'goal_achieved',
            local_date: today,
            ref_id: goalId,
          }),
        );
    }
    return goal;
  });
}

/** Tombstone a goal: its links stay as they are and come back with it. */
export async function deleteGoal(
  db: GritDb,
  ctx: RecordContext,
  goalId: string,
): Promise<Goal | null> {
  return db.transaction('rw', GOAL_TABLES(db), async () => {
    const current = await db.goal.get(goalId);
    if (!current || current.deleted_at) return null;
    return writeRecord(
      db,
      ctx,
      'goal',
      () => ({
        record: setDeleted(ctx, current, new Date().toISOString()),
        fields: ['deleted_at'],
      }),
      'delete',
    );
  });
}

/**
 * Bring a deleted goal back. Its links are editable rows that were never tombstoned (nothing is
 * hidden by the goal's tombstone but the goal itself), so there are no children to send again:
 * unlike a habit's check-ins, they never fall behind another device's pull cursor.
 */
export async function restoreGoal(
  db: GritDb,
  ctx: RecordContext,
  goalId: string,
): Promise<Goal | null> {
  return db.transaction('rw', GOAL_TABLES(db), async () => {
    const current = await db.goal.get(goalId);
    if (!current || !current.deleted_at) return null;
    return writeRecord(db, ctx, 'goal', () => ({
      record: setDeleted(ctx, current, null),
      fields: ['deleted_at'],
    }));
  });
}
