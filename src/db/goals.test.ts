import 'fake-indexeddb/auto';
import { createHabit } from './habit-write';
import { afterEach, describe, expect, it } from 'vitest';
import { goalProgress, type Goal } from '../core';
import {
  createDb,
  createGoal,
  deleteGoal,
  loadDeletedGoals,
  loadGoalData,
  loadRecordContext,
  purgeTombstones,
  restoreGoal,
  setCheckin,
  setGoalHabits,
  setGoalStatus,
  setHabitGoals,
  updateGoal,
  type GoalInput,
  type HabitInput,
} from '.';

const TODAY = '2026-12-06';
const USER = '0190aaaa-0000-7000-8000-0000000000aa';
let n = 0;
const dbs: ReturnType<typeof createDb>[] = [];
afterEach(async () => {
  for (const d of dbs.splice(0)) {
    d.close();
    await d.delete();
  }
});
async function setup() {
  const db = createDb(`goals-${n++}`);
  dbs.push(db);
  return { db, ctx: await loadRecordContext(db, USER) };
}

const habit: HabitInput = {
  name: 'Workout',
  icon: 'flag',
  color: 'clay',
  when_cue: null,
  schedule: { rule: 'daily', times_per_week: null, days: null },
};
const total: GoalInput = {
  name: 'Get fit by March',
  type: 'total',
  target: 48,
  starts_on: null,
  ends_on: '2027-02-28',
};

describe('goals', () => {
  it('creates a goal with its links, from today, and queues them', async () => {
    const { db, ctx } = await setup();
    const { habit: h } = await createHabit(db, ctx, habit, TODAY);
    const { goal, links } = await createGoal(db, ctx, total, [h.id], TODAY);
    expect(goal).toMatchObject({ type: 'total', target: 48, status: 'not_started', unit: null });
    expect(links).toHaveLength(1);
    expect(links[0]).toMatchObject({ habit_id: h.id, goal_id: goal.id, linked_on: TODAY });
    expect(await db.outbox.where('table').equals('habit_goal_link').count()).toBe(1);
  });

  it('refuses input the database would refuse', async () => {
    const { db, ctx } = await setup();
    await expect(createGoal(db, ctx, { ...total, target: 0 }, [], TODAY)).rejects.toThrow(
      RangeError,
    );
    await expect(createGoal(db, ctx, { ...total, target: 1.5 }, [], TODAY)).rejects.toThrow(
      RangeError,
    );
    await expect(
      createGoal(db, ctx, { ...total, starts_on: '2027-03-01', ends_on: '2027-02-01' }, [], TODAY),
    ).rejects.toThrow(RangeError);
    await expect(
      createGoal(db, ctx, { ...total, name: 'x'.repeat(201) }, [], TODAY),
    ).rejects.toThrow(RangeError);
    expect(await db.goal.count()).toBe(0);
  });

  it('edits per field', async () => {
    const { db, ctx } = await setup();
    const { goal } = await createGoal(db, ctx, total, [], TODAY);
    const next = (await updateGoal(db, ctx, goal.id, { ...total, target: 60 }))!;
    expect(next.target).toBe(60);
    expect(next.field_hlc.target! > goal.field_hlc.target!).toBe(true);
    expect(next.field_hlc.name).toBe(goal.field_hlc.name);
  });

  it('closes a link from today and links again with a new row, keeping history', async () => {
    const { db, ctx } = await setup();
    const { habit: h } = await createHabit(db, ctx, habit, '2026-12-01');
    const { goal } = await createGoal(db, ctx, total, [h.id], '2026-12-01');
    await setCheckin(db, ctx, h.id, '2026-12-02', true, TODAY);
    await setGoalHabits(db, ctx, goal.id, [], '2026-12-03');
    await setCheckin(db, ctx, h.id, '2026-12-04', true, TODAY);
    await setGoalHabits(db, ctx, goal.id, [h.id], '2026-12-05');
    await setCheckin(db, ctx, h.id, '2026-12-06', true, TODAY);
    const data = await loadGoalData(db, TODAY);
    expect(data.links.map((l) => [l.linked_on, l.unlinked_on])).toEqual(
      expect.arrayContaining([
        ['2026-12-01', '2026-12-03'],
        ['2026-12-05', null],
      ]),
    );
    const p = goalProgress(data.goals[0]!, data.links, {
      today: TODAY,
      weekStart: 1,
      schedulesOf: () => [
        {
          id: 's',
          created_hlc: '0',
          effective_from: '2026-12-01',
          rule: 'daily',
          times_per_week: null,
          days: null,
          deleted_at: null,
        },
      ],
      events: data.checkins,
    });
    expect(p.count).toBe(2);
  });

  it('sets a habit’s goals from the habit side and leaves unchanged links alone', async () => {
    const { db, ctx } = await setup();
    const { habit: h } = await createHabit(db, ctx, habit, TODAY);
    const a = (await createGoal(db, ctx, total, [h.id], TODAY)).goal;
    const b = (await createGoal(db, ctx, { ...total, name: 'Other' }, [], TODAY)).goal;
    const before = await db.outbox.count();
    await setHabitGoals(db, ctx, h.id, [a.id, b.id], TODAY);
    expect(await db.outbox.count()).toBe(before + 1);
    const written = await setHabitGoals(db, ctx, h.id, [a.id, b.id], TODAY);
    expect(written).toEqual([]);
  });

  it('marks a goal achieved once, with one activity event, and reopens it', async () => {
    const { db, ctx } = await setup();
    const { goal } = await createGoal(db, ctx, total, [], TODAY);
    const done = (await setGoalStatus(db, ctx, goal.id, 'achieved', TODAY))!;
    expect(done).toMatchObject({ status: 'achieved', achieved_on: TODAY });
    expect(done.field_hlc.status).toBe(done.field_hlc.achieved_on);
    const reopened = (await setGoalStatus(db, ctx, goal.id, 'in_progress', TODAY))!;
    expect(reopened).toMatchObject({ status: 'in_progress', achieved_on: null });
    await setGoalStatus(db, ctx, goal.id, 'achieved', '2026-12-07');
    const events = await db.activity_event.toArray();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ kind: 'goal_achieved', ref_id: goal.id, local_date: TODAY });
  });

  it('drops a goal', async () => {
    const { db, ctx } = await setup();
    const { goal } = await createGoal(db, ctx, total, [], TODAY);
    const dropped = (await setGoalStatus(db, ctx, goal.id, 'dropped', TODAY))!;
    expect(dropped).toMatchObject({ status: 'dropped', achieved_on: TODAY });
    expect(await db.activity_event.count()).toBe(0);
    const reopened = (await setGoalStatus(db, ctx, goal.id, 'in_progress', '2026-12-07'))!;
    expect(reopened.achieved_on).toBeNull();
  });

  it('does nothing when the status is already set', async () => {
    const { db, ctx } = await setup();
    const { goal } = await createGoal(db, ctx, total, [], TODAY);
    await setGoalStatus(db, ctx, goal.id, 'achieved', TODAY);
    const before = await db.outbox.count();
    const again = (await setGoalStatus(db, ctx, goal.id, 'achieved', '2026-12-07'))!;
    expect(again.achieved_on).toBe(TODAY);
    expect(await db.outbox.count()).toBe(before);
    const open = await createGoal(db, ctx, { ...total, name: 'Open' }, [], TODAY);
    await setGoalStatus(db, ctx, open.goal.id, 'in_progress', TODAY);
    expect(await db.outbox.where('record_id').equals(open.goal.id).count()).toBe(1);
  });

  it('refuses dates outside 2000 to 9999 or in the wrong shape', async () => {
    const { db, ctx } = await setup();
    for (const starts_on of [
      '12026-01-01',
      '0202-01-01',
      '1999-12-31',
      '2026-1-1',
      'soon',
      '2026-02-30',
      '2026-13-01',
    ])
      await expect(createGoal(db, ctx, { ...total, starts_on }, [], TODAY)).rejects.toThrow(
        RangeError,
      );
    await expect(
      createGoal(db, ctx, { ...total, ends_on: '10000-01-01' }, [], TODAY),
    ).rejects.toThrow(RangeError);
    expect(await db.goal.count()).toBe(0);
  });

  it('keeps a deleted goal’s link when its habit is edited, so Restore brings it back alive', async () => {
    const { db, ctx } = await setup();
    const { habit: h } = await createHabit(db, ctx, habit, TODAY);
    const a = (await createGoal(db, ctx, total, [h.id], TODAY)).goal;
    const b = (await createGoal(db, ctx, { ...total, name: 'Other' }, [], TODAY)).goal;
    await deleteGoal(db, ctx, a.id);
    await setHabitGoals(db, ctx, h.id, [b.id], TODAY);
    await restoreGoal(db, ctx, a.id);
    const links = (await loadGoalData(db, TODAY)).links;
    expect(links.filter((l) => l.goal_id === a.id && !l.unlinked_on)).toHaveLength(1);
    expect(links.filter((l) => l.goal_id === b.id && !l.unlinked_on)).toHaveLength(1);
  });

  it('keeps a deleted habit’s link when its goal is edited', async () => {
    const { db, ctx } = await setup();
    const { habit: h } = await createHabit(db, ctx, habit, TODAY);
    const { habit: other } = await createHabit(db, ctx, { ...habit, name: 'Stretch' }, TODAY);
    const { goal } = await createGoal(db, ctx, total, [h.id], TODAY);
    await db.habit.update(h.id, { deleted_at: '2026-12-06T00:00:00Z' });
    await setGoalHabits(db, ctx, goal.id, [other.id], TODAY);
    await db.habit.update(h.id, { deleted_at: null });
    const open = (await loadGoalData(db, TODAY)).links.filter((l) => !l.unlinked_on);
    expect(open.map((l) => l.habit_id).sort()).toEqual([h.id, other.id].sort());
  });

  it('linking from the sheet keeps links to achieved goals, which count again once reopened', async () => {
    const { db, ctx } = await setup();
    const { habit: h } = await createHabit(db, ctx, habit, TODAY);
    const a = (await createGoal(db, ctx, total, [h.id], TODAY)).goal;
    await setGoalStatus(db, ctx, a.id, 'achieved', TODAY);
    const b = (await createGoal(db, ctx, { ...total, name: 'Other' }, [], TODAY)).goal;
    await setHabitGoals(db, ctx, h.id, [b.id], TODAY);
    await setGoalStatus(db, ctx, a.id, 'in_progress', TODAY);
    const open = (await loadGoalData(db, TODAY)).links.filter((l) => !l.unlinked_on);
    expect(open.map((l) => l.goal_id).sort()).toEqual([a.id, b.id].sort());
  });

  it('deletes and restores a goal; its links stay and come back with it', async () => {
    const { db, ctx } = await setup();
    const { habit: h } = await createHabit(db, ctx, habit, TODAY);
    const { goal } = await createGoal(db, ctx, total, [h.id], TODAY);
    await deleteGoal(db, ctx, goal.id);
    let data = await loadGoalData(db, TODAY);
    expect(data.goals).toEqual([]);
    expect(data.links).toEqual([]);
    expect((await loadDeletedGoals(db)).map((g: Goal) => g.id)).toEqual([goal.id]);
    expect(await restoreGoal(db, ctx, goal.id)).not.toBeNull();
    data = await loadGoalData(db, TODAY);
    expect(data.goals.map((g) => g.id)).toEqual([goal.id]);
    expect(data.links).toHaveLength(1);
    expect(await restoreGoal(db, ctx, goal.id)).toBeNull();
  });

  it('ignores links of a deleted habit', async () => {
    const { db, ctx } = await setup();
    const { habit: h } = await createHabit(db, ctx, habit, TODAY);
    await createGoal(db, ctx, total, [h.id], TODAY);
    await db.habit.update(h.id, { deleted_at: '2026-12-06T00:00:00Z' });
    expect((await loadGoalData(db, TODAY)).links).toEqual([]);
  });

  it('sweeps the links of a purged goal or habit', async () => {
    const { db, ctx } = await setup();
    const { habit: h } = await createHabit(db, ctx, habit, TODAY);
    const { habit: h2 } = await createHabit(db, ctx, { ...habit, name: 'Stretch' }, TODAY);
    const a = (await createGoal(db, ctx, total, [h.id], TODAY)).goal;
    const b = (await createGoal(db, ctx, { ...total, name: 'Other' }, [h2.id], TODAY)).goal;
    await db.outbox.clear();
    await deleteGoal(db, ctx, a.id);
    await db.outbox.clear();
    await db.meta.put({
      key: 'tombstone_seen',
      value: { [`goal:${a.id}`]: '2026-10-01T00:00:00.000Z' },
    });
    await purgeTombstones(db, new Date('2026-12-06T10:00:00Z'));
    expect(await db.goal.get(a.id)).toBeUndefined();
    const left = await db.habit_goal_link.toArray();
    expect(left.map((l) => l.goal_id)).toEqual([b.id]);
  });

  it('sweeps old orphan links after a pull, but keeps queued, young and live ones', async () => {
    const { db, ctx } = await setup();
    const { habit: h } = await createHabit(db, ctx, habit, TODAY);
    const live = (await createGoal(db, ctx, total, [h.id], TODAY)).links[0]!;
    const old = '018bcfe56800-0000-aaaa';
    const mk = (id: string, updated_hlc: string, goal_id = crypto.randomUUID()) => ({
      ...live,
      id,
      goal_id,
      updated_hlc,
    });
    const queued = mk('queued', old);
    const orphan = mk('orphan', old);
    const young = mk('young', '01a2e0c1a000-0000-aaaa');
    await db.habit_goal_link.bulkPut([queued, orphan, young]);
    await db.outbox.clear();
    await db.outbox.add({
      table: 'habit_goal_link',
      record_id: 'queued',
    } as never);
    await purgeTombstones(db, new Date('2026-12-06T10:00:00Z'));
    const ids = (await db.habit_goal_link.toArray()).map((l) => l.id).sort();
    expect(ids).toEqual([live.id, 'queued', 'young'].sort());
  });
});

describe('Amount, Run and Mixed goals (M11)', () => {
  const amount: GoalInput = { ...total, type: 'amount', target: 1000, unit: ' min ' };
  const mixed: GoalInput = {
    ...total,
    type: 'mixed',
    target: 100,
    ends_on: '2027-03-31',
    weights: { a: 60, b: 20 },
  };

  it('keeps an Amount goal’s unit trimmed and refuses one without', async () => {
    const { db, ctx } = await setup();
    const { goal } = await createGoal(db, ctx, amount, [], TODAY);
    expect(goal).toMatchObject({ type: 'amount', unit: 'min', target: 1000 });
    await expect(createGoal(db, ctx, { ...amount, unit: '  ' }, [], TODAY)).rejects.toThrow(
      RangeError,
    );
  });

  it('stores a Run goal with no unit', async () => {
    const { db, ctx } = await setup();
    const { goal } = await createGoal(db, ctx, { ...total, type: 'streak', target: 30 }, [], TODAY);
    expect(goal).toMatchObject({ type: 'streak', unit: null });
  });

  it('needs an end date and whole weights from 0 to 100 for a Mixed goal', async () => {
    const { db, ctx } = await setup();
    await expect(createGoal(db, ctx, { ...mixed, ends_on: null }, [], TODAY)).rejects.toThrow(
      RangeError,
    );
    for (const weights of [{ a: 101 }, { a: 1.5 }, { a: -1 }])
      await expect(createGoal(db, ctx, { ...mixed, weights }, [], TODAY)).rejects.toThrow(
        RangeError,
      );
    const { goal } = await createGoal(db, ctx, mixed, [], TODAY);
    expect(goal.weights).toEqual({ a: 60, b: 20 });
  });

  it('merges weights per key and drops a removed key', async () => {
    const { db, ctx } = await setup();
    const { goal } = await createGoal(db, ctx, mixed, [], TODAY);
    const next = (await updateGoal(db, ctx, goal.id, { ...mixed, weights: { a: 60, c: 40 } }))!;
    expect(next.weights.a).toBe(60);
    expect(next.weights.c).toBe(40);
    expect(next.weights.b ?? null).toBeNull();
    expect(next.field_hlc['weights.a']).toBe(goal.field_hlc['weights.a']);
  });
});
