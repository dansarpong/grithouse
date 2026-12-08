import {
  addDays,
  createdDay,
  daysBetween,
  localDateOf,
  type Goal,
  type LocalDate,
  type Project,
  type Task,
} from '../core';
import { fromLocalDate } from './dates';

const fmt = (d: LocalDate, o: Intl.DateTimeFormatOptions) =>
  fromLocalDate(d).toLocaleDateString('en-GB', o).replace(',', '');
const weekday = (d: LocalDate) => fmt(d, { weekday: 'short' });
/** "Thu 17 Dec" */
const dayDate = (d: LocalDate) => fmt(d, { weekday: 'short', day: 'numeric', month: 'short' });
/** "4 Jan 2027" */
const dateYear = (d: LocalDate) => fmt(d, { day: 'numeric', month: 'short', year: 'numeric' });
const sameYear = (a: LocalDate, b: LocalDate) => a.slice(0, 4) === b.slice(0, 4);

/** "today", "tomorrow", "Thu" (the next 6 days), "Thu 17 Dec", "4 Jan 2027": a task's day in words. */
export function dayWords(day: LocalDate, today: LocalDate): string {
  const ahead = daysBetween(today, day);
  if (ahead === 0) return 'today';
  if (ahead === 1) return 'tomorrow';
  if (ahead >= 2 && ahead <= 6) return weekday(day);
  return sameYear(day, today) ? dayDate(day) : dateYear(day);
}

/** "Due today" · "Due tomorrow" · "Due Thu" · "Due Thu 17 Dec" · "Due 4 Jan 2027" (earlier days the same, never "overdue"). */
export const dueLabel = (due: LocalDate, today: LocalDate): string => `Due ${dayWords(due, today)}`;

/** "Done today" · "Done yesterday" · "Done Thu 3 Dec" · "Done 3 Dec 2025". */
export function doneLabel(done: LocalDate, today: LocalDate): string {
  const ago = daysBetween(done, today);
  if (ago === 0) return 'Done today';
  if (ago === 1) return 'Done yesterday';
  return `Done ${sameYear(done, today) ? dayDate(done) : dateYear(done)}`;
}

/** "Captured today" / "Captured yesterday" / "Captured Fri" (the last 6 days) / "Captured 1 Dec" / "Captured 28 Dec 2025". */
export function capturedLabel(day: LocalDate, today: LocalDate): string {
  const ago = daysBetween(day, today);
  if (ago <= 0) return 'Captured today';
  if (ago === 1) return 'Captured yesterday';
  if (ago <= 6) return `Captured ${weekday(day)}`;
  return `Captured ${sameYear(day, today) ? fmt(day, { day: 'numeric', month: 'short' }) : dateYear(day)}`;
}

export interface TaskTextContext {
  today: LocalDate;
  projects: readonly Project[];
  goals: readonly Goal[];
}

/** Where a task lives: its project, else its goal, else "Inbox". */
export function whereOf(task: Task, ctx: TaskTextContext): string {
  const project = ctx.projects.find((p) => p.id === task.project_id);
  if (project) return project.name;
  const goal = ctx.goals.find((g) => g.id === task.goal_id);
  return goal ? goal.name : 'Inbox';
}

export interface SubOptions {
  /** Name where it lives first (not in the Inbox list or on its own project's page). */
  where?: boolean;
  /** Inbox rows: "Captured today" leads. */
  captured?: boolean;
  /** How its due date shows: always, only when it isn't today, or not at all. */
  date?: 'always' | 'unlessToday' | 'never';
}

/** The 12px line under a task's title: "<where> · <due or done label>", either part may be missing. */
export function taskSub(task: Task, ctx: TaskTextContext, o: SubOptions = {}): string {
  const parts: string[] = [];
  if (o.where) parts.push(whereOf(task, ctx));
  if (o.captured) parts.push(capturedLabel(createdDay(task, localDateOf), ctx.today));
  if (task.status === 'done' && task.completed_on)
    parts.push(doneLabel(task.completed_on, ctx.today));
  else if (task.due_on && (o.date ?? 'always') !== 'never') {
    if (!(o.date === 'unlessToday' && task.due_on === ctx.today))
      parts.push(dueLabel(task.due_on, ctx.today));
  }
  return parts.join(' · ');
}

/** The circle's name: "<Title>, high priority, due today" with parts that don't apply left out. */
export function circleName(task: Task, today: LocalDate): string {
  const parts = [task.title];
  if (task.priority === 'high') parts.push('high priority');
  if (task.due_on) parts.push(`due ${dayWords(task.due_on, today)}`);
  return parts.join(', ');
}

/** A heading for Upcoming's day groups: "Tomorrow", "Fri 11 Dec". */
export function groupHeading(day: LocalDate, today: LocalDate): string {
  return addDays(today, 1) === day ? 'Tomorrow' : dayDate(day);
}

/** A tab count: over 99 reads "99+". */
export const countText = (n: number): string => (n > 99 ? '99+' : String(n));
