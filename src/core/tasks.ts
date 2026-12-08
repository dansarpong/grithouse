import { addDays } from './habits';
import { parseHlc } from './hlc';
import type { LocalDate, Project, Task } from './types';

export const XP_TASK = 5;
export const XP_TASK_HIGH = 10;
export const MAX_TASK_TITLE = 500;
export const MAX_TASK_NOTES = 10_000;
export const MAX_PROJECT_NAME = 200;
/** Tasks due on Today before "All N in Tasks › Today". */
export const DUE_CAP = 5;
/** Days of Upcoming listed by day; later ones fall into one group. */
export const UPCOMING_DAYS = 13;
/** A capture deleted within this long is an undone capture, not listed in Recently deleted. */
export const UNDONE_CAPTURE_MS = 10_000;

/**
 * The `ref_id` of a task's `task_completed` event: the task id, with `:h` when it was high priority
 * at completion. The priority travels in the id because the event has no other field, and so the XP
 * never depends on a task row that may be purged later.
 */
export const taskRef = (id: string, high: boolean): string => (high ? `${id}:h` : id);

export function parseTaskRef(ref: string): { id: string; high: boolean } {
  return ref.endsWith(':h') ? { id: ref.slice(0, -2), high: true } : { id: ref, high: false };
}

/** One entry per task however many devices or re-completions made events; high priority wins. */
export function taskXpEntries(
  events: readonly { ref_id: string; local_date: LocalDate }[],
): { id: string; high: boolean; day: LocalDate }[] {
  const byTask = new Map<string, { id: string; high: boolean; day: LocalDate }>();
  for (const e of events) {
    const { id, high } = parseTaskRef(e.ref_id);
    const prior = byTask.get(id);
    if (!prior) byTask.set(id, { id, high, day: e.local_date });
    else {
      prior.high ||= high;
      if (e.local_date < prior.day) prior.day = e.local_date;
    }
  }
  return [...byTask.values()];
}

const created = (a: Task, b: Task) =>
  a.created_hlc < b.created_hlc ? -1 : a.created_hlc > b.created_hlc ? 1 : 0;
const high = (t: Task) => (t.priority === 'high' ? 0 : 1);
/** The Tasks order within a day: High first, then the order they were made. */
const inDay = (a: Task, b: Task) => high(a) - high(b) || created(a, b);

/** A project that still exists for the person: live, whatever its status. */
export const liveProject = (p: Project | undefined): p is Project => !!p && !p.deleted_at;

/**
 * Tasks the person can see: not deleted, and not hidden by a deleted project (a project's tombstone
 * hides its tasks, like a habit's check-ins, and restoring it brings them back).
 */
export function visibleTasks(tasks: readonly Task[], projects: readonly Project[]): Task[] {
  const live = new Set(projects.filter((p) => !p.deleted_at).map((p) => p.id));
  return tasks.filter((t) => !t.deleted_at && (t.project_id === null || live.has(t.project_id)));
}

/** In the Inbox while it has no project and no goal (a date or High alone keeps it there). */
export const inInbox = (t: Pick<Task, 'project_id' | 'goal_id'>): boolean =>
  t.project_id === null && t.goal_id === null;

/** A done task stays where it was until the day ends. */
const shown = (t: Task, today: LocalDate) => t.status === 'open' || t.completed_on === today;

/** Open and due today or earlier, plus ones finished today: Tasks due and the Today tab. Earlier days first. */
export function dueTasks(tasks: readonly Task[], today: LocalDate): Task[] {
  return tasks
    .filter((t) => t.due_on !== null && t.due_on <= today && shown(t, today))
    .sort((a, b) => (a.due_on! < b.due_on! ? -1 : a.due_on! > b.due_on! ? 1 : 0) || inDay(a, b));
}

/** The Inbox tab: newest capture first, finished-today ones in place. */
export const inboxTasks = (tasks: readonly Task[], today: LocalDate): Task[] =>
  tasks.filter((t) => inInbox(t) && shown(t, today)).sort((a, b) => created(b, a));

/** The Inbox tab's collapsed Done group: finished on an earlier day. */
export const inboxDone = (tasks: readonly Task[], today: LocalDate): Task[] =>
  doneNewest(tasks.filter((t) => inInbox(t) && t.status === 'done' && t.completed_on !== today));

export function doneNewest(tasks: readonly Task[]): Task[] {
  return [...tasks]
    .filter((t) => t.status === 'done')
    .sort((a, b) =>
      (a.completed_on ?? '') < (b.completed_on ?? '')
        ? 1
        : (a.completed_on ?? '') > (b.completed_on ?? '')
          ? -1
          : created(b, a),
    );
}

export interface DayGroup {
  /** The day, or null for the "Later" group. */
  day: LocalDate | null;
  tasks: Task[];
}

/** Upcoming: dated after today, by day for the next 13 days, then Later. Tasks with no date aren't here. */
export function upcomingGroups(tasks: readonly Task[], today: LocalDate): DayGroup[] {
  const ahead = tasks
    .filter((t) => t.due_on !== null && t.due_on > today && shown(t, today))
    .sort((a, b) => (a.due_on! < b.due_on! ? -1 : a.due_on! > b.due_on! ? 1 : 0) || inDay(a, b));
  const last = addDays(today, UPCOMING_DAYS);
  const groups: DayGroup[] = [];
  for (const t of ahead) {
    const day = t.due_on! <= last ? t.due_on! : null;
    const g = groups[groups.length - 1];
    if (g && g.day === day) g.tasks.push(t);
    else groups.push({ day, tasks: [t] });
  }
  return groups;
}

/** Tab counts: open tasks only. */
export const openIn = (tasks: readonly Task[]): number =>
  tasks.filter((t) => t.status === 'open').length;

/** A project's own tasks: open ones in the Tasks order, then its Done list newest first. */
export function projectTasks(
  projectId: string,
  tasks: readonly Task[],
  today: LocalDate,
): { open: Task[]; done: Task[] } {
  const own = tasks.filter((t) => !t.deleted_at && t.project_id === projectId);
  return {
    open: own
      .filter((t) => shown(t, today) && t.status === 'open')
      .sort((a, b) =>
        (a.due_on ?? '\uffff') < (b.due_on ?? '\uffff')
          ? -1
          : (a.due_on ?? '\uffff') > (b.due_on ?? '\uffff')
            ? 1
            : inDay(a, b),
      ),
    done: doneNewest(own),
  };
}

export interface ProjectProgress {
  done: number;
  total: number;
  pct: number;
}

/** A project's progress from its visible tasks: done of total. A project with none is 0%. */
export function projectProgress(
  project: Pick<Project, 'id'>,
  tasks: readonly Task[],
): ProjectProgress {
  const own = tasks.filter((t) => !t.deleted_at && t.project_id === project.id);
  const done = own.filter((t) => t.status === 'done').length;
  return { done, total: own.length, pct: own.length ? Math.round((done / own.length) * 100) : 0 };
}

/** Projects on the Projects tab: active ones, most recently changed first. */
export const activeProjects = (projects: readonly Project[]): Project[] =>
  projects
    .filter((p) => !p.deleted_at && p.status === 'open')
    .sort((a, b) => (a.updated_hlc < b.updated_hlc ? 1 : a.updated_hlc > b.updated_hlc ? -1 : 0));

export const closedProjects = (projects: readonly Project[]): Project[] =>
  projects
    .filter((p) => !p.deleted_at && p.status !== 'open')
    .sort((a, b) => (a.updated_hlc < b.updated_hlc ? 1 : a.updated_hlc > b.updated_hlc ? -1 : 0));

/** The local day a record was made on this or another device, from its creation stamp. */
export function createdDay(
  task: Pick<Task, 'created_hlc'>,
  localDateOf: (d: Date) => LocalDate,
): LocalDate {
  return localDateOf(new Date(parseHlc(task.created_hlc).physical));
}

/** A task deleted so soon after it was made that it was an undone capture. */
export function undoneCapture(task: Pick<Task, 'created_hlc' | 'deleted_at'>): boolean {
  return (
    !!task.deleted_at &&
    Date.parse(task.deleted_at) - parseHlc(task.created_hlc).physical <= UNDONE_CAPTURE_MS
  );
}
