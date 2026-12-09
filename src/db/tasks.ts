import {
  createAppendOnly,
  createRecord,
  inInbox,
  MAX_PROJECT_NAME,
  MAX_TASK_NOTES,
  MAX_TASK_TITLE,
  setDeleted,
  taskRef,
  updateRecord,
  type ActivityEvent,
  type LocalDate,
  type RecordContext,
  type Project,
  type ProjectStatus,
  type Task,
  type TaskPriority,
} from '../core';
import type { GritDb } from './schema';
import { appendRecord, writeRecord } from './write';

export interface TaskInput {
  title: string;
  due_on: LocalDate | null;
  priority: TaskPriority;
  project_id?: string | null;
  goal_id?: string | null;
  notes?: string | null;
}

export interface TaskData {
  tasks: Task[];
  projects: Project[];
}

const codePoints = (text: string) => [...text].length;
const TABLES = (db: GritDb) => [db.task, db.project, db.activity_event, db.outbox, db.meta];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Mirrors the database checks, so a bad write fails here rather than stalling the sync queue. */
function assertValid(input: TaskInput): void {
  if (input.title.trim() === '') throw new RangeError('A task needs a title');
  if (codePoints(input.title) > MAX_TASK_TITLE) throw new RangeError('The title is too long');
  if (input.notes && codePoints(input.notes) > MAX_TASK_NOTES)
    throw new RangeError('The notes are too long');
  if (input.due_on !== null && !DATE.test(input.due_on)) throw new RangeError('Not a date');
}

/** The goal of a task in a project is its project's: one goal per task. */
async function goalFor(db: GritDb, projectId: string | null, goalId: string | null) {
  if (projectId === null) return goalId;
  const project = await db.project.get(projectId);
  return project?.goal_id ?? null;
}

/** Capture, and the editor's Save as a new task: in the Inbox unless a project or goal is set. */
export async function createTask(db: GritDb, ctx: RecordContext, input: TaskInput): Promise<Task> {
  assertValid(input);
  const project_id = input.project_id ?? null;
  const goal_id = await goalFor(db, project_id, input.goal_id ?? null);
  return writeRecord(db, ctx, 'task', () => {
    const record = createRecord<Task>(ctx, {
      title: input.title.trim(),
      notes: input.notes?.trim() ? input.notes : null,
      due_on: input.due_on,
      priority: input.priority,
      project_id,
      goal_id,
      in_inbox: inInbox({ project_id, goal_id }),
      status: 'open',
      completed_on: null,
      sort_order: 0,
    });
    return { record, fields: ['*'] };
  });
}

/** Save the editor's fields; `in_inbox` follows the project and goal. */
export async function updateTask(
  db: GritDb,
  ctx: RecordContext,
  taskId: string,
  input: TaskInput,
): Promise<Task | null> {
  assertValid(input);
  return db.transaction('rw', TABLES(db), async () => {
    const current = await db.task.get(taskId);
    if (!current) return null;
    const revive = !!current.deleted_at;
    const wanted = input.project_id ?? null;
    const project = wanted ? await db.project.get(wanted) : undefined;
    const project_id = wanted && project && !project.deleted_at ? wanted : null;
    const goal_id = await goalFor(db, project_id, input.goal_id ?? null);
    return writeRecord(db, ctx, 'task', () => {
      const next = updateRecord(ctx, revive ? setDeleted(ctx, current, null) : current, {
        title: input.title.trim(),
        notes: input.notes?.trim() ? input.notes : null,
        due_on: input.due_on,
        priority: input.priority,
        project_id,
        goal_id,
        in_inbox: inInbox({ project_id, goal_id }),
      });
      return revive ? { record: next.record, fields: ['deleted_at', ...next.fields] } : next;
    });
  });
}

/** Every task and project not deleted (a project's tombstone hides its tasks in the views). */
export async function loadTaskData(db: GritDb): Promise<TaskData> {
  const [tasks, projects] = await Promise.all([
    db.task.filter((t) => !t.deleted_at).toArray(),
    db.project.filter((p) => !p.deleted_at).toArray(),
  ]);
  return { tasks, projects };
}

/**
 * Tick a task or open it again. Status and the day share one stamp. Finishing records one
 * `task_completed` event per task however many devices, taps or re-completions: the event's
 * `ref_id` carries the priority at the first completion, and an existing event of the task (any
 * priority) means no new one, so reopening and ticking again never pays twice.
 */
export async function setTaskDone(
  db: GritDb,
  ctx: RecordContext,
  taskId: string,
  done: boolean,
  today: LocalDate,
): Promise<Task | null> {
  return db.transaction('rw', TABLES(db), async () => {
    const current = await db.task.get(taskId);
    if (!current || current.deleted_at) return null;
    if ((current.status === 'done') === done) return current;
    const task = await writeRecord(db, ctx, 'task', () =>
      updateRecord(ctx, current, {
        status: done ? 'done' : 'open',
        completed_on: done ? today : null,
      }),
    );
    if (done) {
      const had = await db.activity_event
        .where('[kind+ref_id]')
        .between(['task_completed', taskId], ['task_completed', `${taskId}:￿`])
        .filter((e) => e.ref_id === taskId || e.ref_id === `${taskId}:h`)
        .count();
      if (had === 0)
        await appendRecord(db, ctx, 'activity_event', () =>
          createAppendOnly<ActivityEvent>(ctx, {
            kind: 'task_completed',
            local_date: today,
            ref_id: taskRef(taskId, current.priority === 'high'),
          }),
        );
    }
    return task;
  });
}

export async function deleteTask(
  db: GritDb,
  ctx: RecordContext,
  taskId: string,
): Promise<Task | null> {
  return db.transaction('rw', TABLES(db), async () => {
    const current = await db.task.get(taskId);
    if (!current || current.deleted_at) return null;
    return writeRecord(
      db,
      ctx,
      'task',
      () => ({
        record: setDeleted(ctx, current, new Date().toISOString()),
        fields: ['deleted_at'],
      }),
      'delete',
    );
  });
}

const UNDONE_KEY = 'undone_captures';
const UNDONE_KEEP = 200;

async function undoneIds(db: GritDb): Promise<string[]> {
  const row = await db.meta.get(UNDONE_KEY);
  return Array.isArray(row?.value) ? (row.value as string[]) : [];
}

/**
 * The Undo tap on a capture: the task is tombstoned like any delete, and this device remembers the
 * id so Recently deleted doesn't list it. A delete made any other way is always listed.
 */
export async function undoCapture(
  db: GritDb,
  ctx: RecordContext,
  taskId: string,
): Promise<Task | null> {
  return db.transaction('rw', TABLES(db), async () => {
    const gone = await deleteTask(db, ctx, taskId);
    if (gone) {
      const ids = [...(await undoneIds(db)), taskId].slice(-UNDONE_KEEP);
      await db.meta.put({ key: UNDONE_KEY, value: ids });
    }
    return gone;
  });
}

/**
 * Bring a deleted task back. If its project was deleted meanwhile it returns to the Inbox (the
 * project link is cleared); its goal stays.
 */
export async function restoreTask(
  db: GritDb,
  ctx: RecordContext,
  taskId: string,
): Promise<Task | null> {
  return db.transaction('rw', TABLES(db), async () => {
    const current = await db.task.get(taskId);
    if (!current || !current.deleted_at) return null;
    const project = current.project_id ? await db.project.get(current.project_id) : undefined;
    const orphaned = current.project_id !== null && (!project || !!project.deleted_at);
    return writeRecord(db, ctx, 'task', () => {
      const back = updateRecord(
        ctx,
        setDeleted(ctx, current, null),
        orphaned
          ? { project_id: null, in_inbox: inInbox({ project_id: null, goal_id: current.goal_id }) }
          : {},
      );
      return { record: back.record, fields: ['deleted_at', ...back.fields] };
    });
  });
}

export interface ProjectInput {
  name: string;
  goal_id: string | null;
  status?: ProjectStatus;
}

function assertProject(input: ProjectInput): void {
  if (input.name.trim() === '') throw new RangeError('A project needs a name');
  if (codePoints(input.name) > MAX_PROJECT_NAME) throw new RangeError('The name is too long');
}

export async function createProject(
  db: GritDb,
  ctx: RecordContext,
  input: ProjectInput,
): Promise<Project> {
  assertProject(input);
  return writeRecord(db, ctx, 'project', () => ({
    record: createRecord<Project>(ctx, {
      name: input.name.trim(),
      goal_id: input.goal_id,
      status: input.status ?? 'open',
      sort_order: 0,
    }),
    fields: ['*'],
  }));
}

/** Edit a project. A new goal reaches its tasks: each takes its project's goal. */
export async function updateProject(
  db: GritDb,
  ctx: RecordContext,
  projectId: string,
  input: ProjectInput,
): Promise<Project | null> {
  assertProject(input);
  return db.transaction('rw', TABLES(db), async () => {
    const current = await db.project.get(projectId);
    if (!current || current.deleted_at) return null;
    const project = await writeRecord(db, ctx, 'project', () =>
      updateRecord(ctx, current, {
        name: input.name.trim(),
        goal_id: input.goal_id,
        status: input.status ?? current.status,
      }),
    );
    if (current.goal_id !== input.goal_id) {
      const own = await db.task.where('project_id').equals(projectId).toArray();
      for (const t of own)
        if (!t.deleted_at && t.goal_id !== input.goal_id)
          await writeRecord(db, ctx, 'task', () =>
            updateRecord(ctx, t, { goal_id: input.goal_id }),
          );
    }
    return project;
  });
}

/** Tombstone a project: its tasks stay as they are and are hidden with it. */
export async function deleteProject(
  db: GritDb,
  ctx: RecordContext,
  projectId: string,
): Promise<Project | null> {
  return db.transaction('rw', TABLES(db), async () => {
    const current = await db.project.get(projectId);
    if (!current || current.deleted_at) return null;
    return writeRecord(
      db,
      ctx,
      'project',
      () => ({
        record: setDeleted(ctx, current, new Date().toISOString()),
        fields: ['deleted_at'],
      }),
      'delete',
    );
  });
}

/** Bring a deleted project back: its tasks (never tombstoned with it) show again. */
export async function restoreProject(
  db: GritDb,
  ctx: RecordContext,
  projectId: string,
): Promise<Project | null> {
  return db.transaction('rw', TABLES(db), async () => {
    const current = await db.project.get(projectId);
    if (!current || !current.deleted_at) return null;
    return writeRecord(db, ctx, 'project', () => ({
      record: setDeleted(ctx, current, null),
      fields: ['deleted_at'],
    }));
  });
}

export interface DeletedTasks {
  tasks: Task[];
  projects: Project[];
}

/** Deleted tasks and projects (a project's own tasks aren't tombstoned, so they aren't listed one by one). A capture undone on this device isn't listed. */
export async function loadDeletedTasks(db: GritDb): Promise<DeletedTasks> {
  const undone = new Set(await undoneIds(db));
  const [tasks, projects] = await Promise.all([
    db.task.filter((t) => !!t.deleted_at && !undone.has(t.id)).toArray(),
    db.project.filter((p) => !!p.deleted_at).toArray(),
  ]);
  return { tasks, projects };
}
