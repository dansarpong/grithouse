import { describe, expect, it } from 'vitest';
import type { Goal, Project, Task } from '../core';
import { capturedLabel, circleName, doneLabel, dueLabel, taskSub, countText } from './task-text';

const today = '2026-12-09';
const task = (over: Partial<Task>): Task =>
  ({
    id: 't',
    title: 'Write',
    priority: 'normal',
    project_id: null,
    goal_id: null,
    due_on: null,
    status: 'open',
    completed_on: null,
    created_hlc: '0000a4f8b0c0-0000-a',
    ...over,
  }) as Task;
const ctx = {
  today,
  projects: [{ id: 'p', name: 'Sync engine' }] as Project[],
  goals: [{ id: 'g', name: 'Get fit by March' }] as Goal[],
};

describe('task labels', () => {
  it('due labels', () => {
    expect(dueLabel('2026-12-09', today)).toBe('Due today');
    expect(dueLabel('2026-12-10', today)).toBe('Due tomorrow');
    expect(dueLabel('2026-12-11', today)).toBe('Due Fri');
    expect(dueLabel('2026-12-15', today)).toBe('Due Tue');
    expect(dueLabel('2026-12-16', today)).toBe('Due Wed 16 Dec');
    expect(dueLabel('2027-01-04', today)).toBe('Due 4 Jan 2027');
    expect(dueLabel('2026-12-08', today)).toBe('Due Tue 8 Dec');
  });
  it('done and captured labels', () => {
    expect(doneLabel('2026-12-09', today)).toBe('Done today');
    expect(doneLabel('2026-12-08', today)).toBe('Done yesterday');
    expect(doneLabel('2026-12-03', today)).toBe('Done Thu 3 Dec');
    expect(doneLabel('2025-12-03', today)).toBe('Done 3 Dec 2025');
    expect(capturedLabel('2026-12-09', today)).toBe('Captured today');
    expect(capturedLabel('2026-12-08', today)).toBe('Captured yesterday');
    expect(capturedLabel('2026-12-04', today)).toBe('Captured Fri');
    expect(capturedLabel('2026-12-01', today)).toBe('Captured 1 Dec');
    expect(capturedLabel('2025-12-28', today)).toBe('Captured 28 Dec 2025');
  });
  it('sublines', () => {
    expect(
      taskSub(task({ project_id: 'p', due_on: today }), ctx, { where: true, date: 'unlessToday' }),
    ).toBe('Sync engine');
    expect(
      taskSub(task({ goal_id: 'g', due_on: '2026-12-08' }), ctx, {
        where: true,
        date: 'unlessToday',
      }),
    ).toBe('Get fit by March · Due Tue 8 Dec');
    expect(taskSub(task({ due_on: today }), ctx, { where: true, date: 'unlessToday' })).toBe(
      'Inbox',
    );
    expect(
      taskSub(task({ status: 'done', completed_on: today, project_id: 'p' }), ctx, { where: true }),
    ).toBe('Sync engine · Done today');
    expect(taskSub(task({ due_on: today }), ctx, {})).toBe('Due today');
    expect(taskSub(task({}), ctx, {})).toBe('');
  });
  it('the circle name leaves out what does not apply', () => {
    expect(circleName(task({ priority: 'high', due_on: today }), today)).toBe(
      'Write, high priority, due today',
    );
    expect(circleName(task({}), today)).toBe('Write');
  });
  it('counts over 99', () => {
    expect(countText(99)).toBe('99');
    expect(countText(100)).toBe('99+');
  });
});
