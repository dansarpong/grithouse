import { describe, expect, it } from 'vitest';
import { computeXp, levelAt, xpAtLevel } from './xp';
import {
  activeProjects,
  closedProjects,
  dueTasks,
  inboxDone,
  inboxTasks,
  inInbox,
  parseTaskRef,
  projectProgress,
  projectTasks,
  taskRef,
  taskXpEntries,
  upcomingGroups,
  visibleTasks,
} from './tasks';
import type { Project, Task } from './types';

const task = (over: Partial<Task>): Task =>
  ({
    id: 't',
    user_id: 'u',
    created_hlc: 'a',
    updated_hlc: 'a',
    device_id: 'd',
    deleted_at: null,
    field_hlc: {},
    title: 'x',
    notes: null,
    due_on: null,
    priority: 'normal',
    project_id: null,
    goal_id: null,
    in_inbox: true,
    status: 'open',
    completed_on: null,
    sort_order: 0,
    ...over,
  }) as Task;

const base = {
  ticks: [],
  schedulesOf: () => [],
  links: [],
  moodDates: [],
  weekStart: 1 as const,
  today: '2026-12-08',
};

describe('task refs', () => {
  it('carry the priority in the id', () => {
    expect(taskRef('abc', false)).toBe('abc');
    expect(taskRef('abc', true)).toBe('abc:h');
    expect(parseTaskRef('abc:h')).toEqual({ id: 'abc', high: true });
    expect(parseTaskRef('abc')).toEqual({ id: 'abc', high: false });
  });
  it('count a task once, high priority winning', () => {
    const e = taskXpEntries([
      { ref_id: 'a', local_date: '2026-12-02' },
      { ref_id: 'a:h', local_date: '2026-12-01' },
      { ref_id: 'b', local_date: '2026-12-03' },
    ]);
    expect(e).toEqual([
      { id: 'a', high: true, day: '2026-12-01' },
      { id: 'b', high: false, day: '2026-12-03' },
    ]);
  });
});

describe('task XP', () => {
  it('is 5, or 10 when high priority, once per task', () => {
    const x = computeXp({
      ...base,
      taskEvents: [
        { ref_id: 'a', local_date: '2026-12-08' },
        { ref_id: 'b:h', local_date: '2026-12-08' },
        { ref_id: 'b', local_date: '2026-12-08' },
      ],
    });
    expect(x.total).toBe(15);
    expect(x.tasks).toBe(2);
  });
  it('never shrinks when the task is gone: it is counted from the events alone', () => {
    const events = [{ ref_id: 'a:h', local_date: '2026-12-08' }];
    expect(computeXp({ ...base, taskEvents: events }).total).toBe(10);
    expect(computeXp({ ...base, taskEvents: [...events] }).total).toBe(10);
  });
  it('replays into level-ups', () => {
    const taskEvents = Array.from({ length: 12 }, (_, i) => ({
      ref_id: `t${i}:h`,
      local_date: '2026-12-08',
    }));
    expect(levelAt(computeXp({ ...base, taskEvents }).total).level).toBe(2);
    const { totals, endDay } = xpAtLevel({ ...base, taskEvents }, 70);
    expect(endDay).toBe('2026-12-08');
    expect(totals.total).toBeGreaterThanOrEqual(70);
  });
});

describe('quest xp', () => {
  it('counts each quest once, never shrinks, and replays into level-ups', () => {
    const questEvents = [
      { ref_id: '2026-11-30:pair', local_date: '2026-12-06' },
      { ref_id: '2026-11-30:pair', local_date: '2026-12-06' },
    ];
    const x = computeXp({ ...base, questEvents });
    expect(x.quests).toBe(1);
    expect(x.total).toBe(100);
    expect(levelAt(x.total).level).toBe(2);
    const { totals, endDay } = xpAtLevel({ ...base, questEvents }, 70);
    expect(endDay).toBe('2026-12-06');
    expect(totals.quests).toBe(1);
  });
});

describe('lists', () => {
  const today = '2026-12-08';
  const ids = (l: Task[]) => l.map((t) => t.id);
  it('Tasks due: earlier days first, then today, High first, finished-today in place', () => {
    const list = dueTasks(
      [
        task({ id: 'a', due_on: today, created_hlc: 'b' }),
        task({ id: 'b', due_on: today, status: 'done', completed_on: today, created_hlc: 'c' }),
        task({ id: 'c', due_on: today, status: 'done', completed_on: '2026-12-07' }),
        task({ id: 'd', due_on: '2026-12-07' }),
        task({ id: 'e', due_on: '2026-12-09' }),
        task({ id: 'g', due_on: null }),
        task({ id: 'h', due_on: today, priority: 'high', created_hlc: 'z' }),
        task({ id: 'i', due_on: '2026-12-05' }),
      ],
      today,
    );
    expect(ids(list)).toEqual(['i', 'd', 'h', 'a', 'b']);
  });
  it('a deleted project hides its tasks, and restoring it brings them back', () => {
    const t = [
      task({ id: 'a', project_id: 'p' }),
      task({ id: 'b' }),
      task({ id: 'c', deleted_at: 'x' }),
    ];
    const p = (deleted: boolean) => [{ id: 'p', deleted_at: deleted ? 'x' : null } as Project];
    expect(ids(visibleTasks(t, p(false)))).toEqual(['a', 'b']);
    expect(ids(visibleTasks(t, [].concat(p(true) as never)))).toEqual(['b']);
    expect(ids(visibleTasks(t, []))).toEqual(['b']);
  });
  it('the Inbox is no project and no goal, newest first', () => {
    const list = inboxTasks(
      [
        task({ id: 'a', created_hlc: 'a' }),
        task({ id: 'b', created_hlc: 'b' }),
        task({ id: 'c', project_id: 'p', in_inbox: false }),
        task({ id: 'd', goal_id: 'g', in_inbox: false }),
        task({ id: 'e', status: 'done', completed_on: today, created_hlc: 'c' }),
        task({ id: 'f', status: 'done', completed_on: '2026-12-01', created_hlc: 'd' }),
      ],
      today,
    );
    expect(ids(list)).toEqual(['e', 'b', 'a']);
    expect(inInbox({ project_id: null, goal_id: null })).toBe(true);
    expect(inInbox({ project_id: 'p', goal_id: null })).toBe(false);
  });
  it('the Inbox Done group holds earlier days, newest first', () => {
    const list = inboxDone(
      [
        task({ id: 'a', status: 'done', completed_on: '2026-12-01' }),
        task({ id: 'b', status: 'done', completed_on: '2026-12-03' }),
        task({ id: 'c', status: 'done', completed_on: today }),
        task({ id: 'd' }),
      ],
      today,
    );
    expect(ids(list)).toEqual(['b', 'a']);
  });
  it('Upcoming groups the next 13 days by day, then Later', () => {
    const groups = upcomingGroups(
      [
        task({ id: 'a', due_on: '2026-12-09' }),
        task({ id: 'b', due_on: '2026-12-09', priority: 'high' }),
        task({ id: 'c', due_on: '2026-12-21' }),
        task({ id: 'd', due_on: '2026-12-22' }),
        task({ id: 'e', due_on: '2027-01-04' }),
        task({ id: 'f', due_on: today }),
        task({ id: 'g' }),
      ],
      today,
    );
    expect(groups.map((g) => [g.day, ids(g.tasks)])).toEqual([
      ['2026-12-09', ['b', 'a']],
      ['2026-12-21', ['c']],
      [null, ['d', 'e']],
    ]);
  });
  it('project progress is done of visible tasks, and its lists are ordered', () => {
    const tasks = [
      task({ id: 'a', project_id: 'p', status: 'done', completed_on: '2026-12-02' }),
      task({ id: 'b', project_id: 'p', due_on: '2026-12-10' }),
      task({ id: 'c', project_id: 'p', deleted_at: 'x' }),
      task({ id: 'd', project_id: 'q' }),
      task({ id: 'e', project_id: 'p', status: 'done', completed_on: '2026-12-04' }),
      task({ id: 'f', project_id: 'p', due_on: '2026-12-09' }),
    ];
    expect(projectProgress({ id: 'p' }, tasks)).toEqual({ done: 2, total: 4, pct: 50 });
    expect(projectProgress({ id: 'z' }, tasks)).toEqual({ done: 0, total: 0, pct: 0 });
    const l = projectTasks('p', tasks, today);
    expect(ids(l.open)).toEqual(['f', 'b']);
    expect(ids(l.done)).toEqual(['e', 'a']);
  });
  it('active and closed projects', () => {
    const ps = [
      { id: 'a', status: 'open', updated_hlc: '1', deleted_at: null },
      { id: 'b', status: 'open', updated_hlc: '2', deleted_at: null },
      { id: 'c', status: 'done', updated_hlc: '3', deleted_at: null },
      { id: 'd', status: 'open', updated_hlc: '4', deleted_at: 'x' },
    ] as Project[];
    expect(activeProjects(ps).map((p) => p.id)).toEqual(['b', 'a']);
    expect(closedProjects(ps).map((p) => p.id)).toEqual(['c']);
  });
});
