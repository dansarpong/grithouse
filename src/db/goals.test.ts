import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { goalProgress, type Goal } from '../core';
import {
  createDb,
  createGoal,
  createHabit,
  deleteGoal,
  loadDeletedGoals,
  loadGoalData,
  loadRecordContext,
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
    expect((await setGoalStatus(db, ctx, goal.id, 'dropped', TODAY))!.status).toBe('dropped');
    expect(await db.activity_event.count()).toBe(0);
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
});
