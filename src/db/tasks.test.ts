import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createDb,
  createProject,
  createTask,
  deleteProject,
  deleteTask,
  loadDeletedTasks,
  loadGame,
  loadRecordContext,
  loadTaskData,
  restoreProject,
  restoreTask,
  setTaskDone,
  updateProject,
  updateTask,
} from '.';
import { computeXp } from '../core';

const TODAY = '2026-12-08';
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
  const db = createDb(`tasks-${n++}`);
  dbs.push(db);
  return { db, ctx: await loadRecordContext(db, USER) };
}
const input = { title: 'Book a physio session', due_on: TODAY, priority: 'normal' as const };

async function xp(db: ReturnType<typeof createDb>) {
  const g = await loadGame(db, USER, TODAY);
  return computeXp({
    ticks: [],
    schedulesOf: () => [],
    links: [],
    moodDates: [],
    taskEvents: g.xp.taskEvents,
    weekStart: 1,
    today: TODAY,
  }).total;
}

describe('tasks', () => {
  it('captures to the inbox and queues it', async () => {
    const { db, ctx } = await setup();
    const t = await createTask(db, ctx, input);
    expect(t).toMatchObject({ title: input.title, in_inbox: true, status: 'open', due_on: TODAY });
    expect(await db.outbox.where('table').equals('task').count()).toBe(1);
    expect((await loadTaskData(db)).tasks).toHaveLength(1);
  });

  it('refuses what the database would refuse', async () => {
    const { db, ctx } = await setup();
    await expect(createTask(db, ctx, { ...input, title: '  ' })).rejects.toThrow(RangeError);
    await expect(createTask(db, ctx, { ...input, title: 'x'.repeat(501) })).rejects.toThrow(
      RangeError,
    );
    expect(await db.task.count()).toBe(0);
  });

  it('completing earns 5, or 10 when high, once however often it is reopened', async () => {
    const { db, ctx } = await setup();
    const a = await createTask(db, ctx, input);
    const b = await createTask(db, ctx, { ...input, priority: 'high' });
    await setTaskDone(db, ctx, a.id, true, TODAY);
    expect(await xp(db)).toBe(5);
    await setTaskDone(db, ctx, b.id, true, TODAY);
    expect(await xp(db)).toBe(15);
    await setTaskDone(db, ctx, a.id, false, TODAY);
    await setTaskDone(db, ctx, a.id, true, TODAY);
    expect(await xp(db)).toBe(15);
    expect(await db.activity_event.count()).toBe(2);
    const done = await db.task.get(a.id);
    expect(done).toMatchObject({ status: 'done', completed_on: TODAY });
  });

  it('raising priority after completion never pays a second time', async () => {
    const { db, ctx } = await setup();
    const a = await createTask(db, ctx, input);
    await setTaskDone(db, ctx, a.id, true, TODAY);
    await db.task.update(a.id, { priority: 'high' });
    await setTaskDone(db, ctx, a.id, false, TODAY);
    await setTaskDone(db, ctx, a.id, true, TODAY);
    expect(await xp(db)).toBe(5);
  });

  it('reopening clears the day and keeps the XP', async () => {
    const { db, ctx } = await setup();
    const a = await createTask(db, ctx, input);
    await setTaskDone(db, ctx, a.id, true, TODAY);
    await setTaskDone(db, ctx, a.id, false, TODAY);
    expect(await db.task.get(a.id)).toMatchObject({ status: 'open', completed_on: null });
    expect(await xp(db)).toBe(5);
  });

  it('deleting a done task keeps its XP', async () => {
    const { db, ctx } = await setup();
    const a = await createTask(db, ctx, input);
    await setTaskDone(db, ctx, a.id, true, TODAY);
    await deleteTask(db, ctx, a.id);
    expect((await loadTaskData(db)).tasks).toHaveLength(0);
    expect(await xp(db)).toBe(5);
  });

  it('a tick on a deleted or missing task does nothing', async () => {
    const { db, ctx } = await setup();
    const a = await createTask(db, ctx, input);
    await deleteTask(db, ctx, a.id);
    expect(await setTaskDone(db, ctx, a.id, true, TODAY)).toBeNull();
    expect(await setTaskDone(db, ctx, 'nope', true, TODAY)).toBeNull();
    expect(await db.activity_event.count()).toBe(0);
  });

  it('a task is in the Inbox until it has a project or goal, and a project brings its goal', async () => {
    const { db, ctx } = await setup();
    const goal = 'g-1';
    const p = await createProject(db, ctx, { name: 'Sync engine', goal_id: goal });
    const t = await createTask(db, ctx, { ...input, project_id: p.id });
    expect(t).toMatchObject({ in_inbox: false, project_id: p.id, goal_id: goal });
    const free = await createTask(db, ctx, input);
    expect(free.in_inbox).toBe(true);
    const moved = await updateTask(db, ctx, free.id, { ...input, goal_id: 'g-2' });
    expect(moved).toMatchObject({ in_inbox: false, goal_id: 'g-2' });
    const back = await updateTask(db, ctx, free.id, { ...input, goal_id: null });
    expect(back?.in_inbox).toBe(true);
  });

  it('saving edits the fields and refuses a bad title or notes', async () => {
    const { db, ctx } = await setup();
    const t = await createTask(db, ctx, input);
    const saved = await updateTask(db, ctx, t.id, {
      title: ' New title ',
      notes: 'some notes',
      due_on: null,
      priority: 'high',
    });
    expect(saved).toMatchObject({
      title: 'New title',
      notes: 'some notes',
      due_on: null,
      priority: 'high',
    });
    await expect(updateTask(db, ctx, t.id, { ...input, title: '' })).rejects.toThrow(RangeError);
    await expect(
      updateTask(db, ctx, t.id, { ...input, notes: 'x'.repeat(10_001) }),
    ).rejects.toThrow(RangeError);
  });

  it('a new goal on a project reaches its tasks', async () => {
    const { db, ctx } = await setup();
    const p = await createProject(db, ctx, { name: 'P', goal_id: null });
    const t = await createTask(db, ctx, { ...input, project_id: p.id });
    await updateProject(db, ctx, p.id, { name: 'P', goal_id: 'g-9' });
    expect((await db.task.get(t.id))?.goal_id).toBe('g-9');
  });

  it('deleting a project keeps its tasks and restoring it brings them back', async () => {
    const { db, ctx } = await setup();
    const p = await createProject(db, ctx, { name: 'P', goal_id: null });
    const t = await createTask(db, ctx, { ...input, project_id: p.id });
    await deleteProject(db, ctx, p.id);
    expect((await db.task.get(t.id))?.deleted_at).toBeNull();
    expect((await loadTaskData(db)).projects).toHaveLength(0);
    const deleted = await loadDeletedTasks(db);
    expect(deleted.projects.map((x) => x.id)).toEqual([p.id]);
    expect(deleted.tasks).toHaveLength(0);
    await restoreProject(db, ctx, p.id);
    expect((await loadTaskData(db)).projects).toHaveLength(1);
  });

  it('restoring a task whose project was deleted sends it to the Inbox and keeps its goal', async () => {
    const { db, ctx } = await setup();
    const p = await createProject(db, ctx, { name: 'P', goal_id: 'g-1' });
    const t = await createTask(db, ctx, { ...input, project_id: p.id });
    await deleteTask(db, ctx, t.id);
    await deleteProject(db, ctx, p.id);
    const back = await restoreTask(db, ctx, t.id);
    expect(back).toMatchObject({
      deleted_at: null,
      project_id: null,
      goal_id: 'g-1',
      in_inbox: false,
    });
    const plain = await createTask(db, ctx, input);
    await deleteTask(db, ctx, plain.id);
    expect(await restoreTask(db, ctx, plain.id)).toMatchObject({
      project_id: null,
      in_inbox: true,
    });
  });

  it('an undone capture is not listed in Recently deleted, a later delete is', async () => {
    const { db, ctx } = await setup();
    const a = await createTask(db, ctx, input);
    await deleteTask(db, ctx, a.id);
    expect((await loadDeletedTasks(db)).tasks).toHaveLength(0);
    const b = await createTask(db, ctx, input);
    await db.task.update(b.id, { created_hlc: '000000000001-0000-a' });
    await deleteTask(db, ctx, b.id);
    expect((await loadDeletedTasks(db)).tasks.map((x) => x.id)).toEqual([b.id]);
  });

  it('refuses a project with no name or a name that is too long', async () => {
    const { db, ctx } = await setup();
    await expect(createProject(db, ctx, { name: ' ', goal_id: null })).rejects.toThrow(RangeError);
    await expect(createProject(db, ctx, { name: 'x'.repeat(201), goal_id: null })).rejects.toThrow(
      RangeError,
    );
  });
});
