import { levelAt, type Task } from '../core';
import { buzz, TICK_BUZZ } from './game';
import { setLevelPending } from '../db/game';
import { habits } from './habits.svelte';
import { projectProgress } from '../core/tasks';
import { ui } from './ui.svelte';

/** The toast line: the project's new count, else the goal's name, else nothing. */
function lineFor(task: Task): string {
  const project = habits.project(task.project_id ?? '');
  if (project) {
    const p = projectProgress(project, habits.tasks);
    return `${project.name} · ${p.done} of ${p.total} done`;
  }
  const goal = task.goal_id ? habits.goal(task.goal_id) : undefined;
  return goal ? goal.name : '';
}

function notSaved(task: Task, wasDone: boolean, kind: 'full' | 'other') {
  ui.showError(
    wasDone ? `${task.title} is still marked done` : `${task.title} wasn’t marked done`,
    kind === 'full'
      ? 'This device is out of storage. Free up some space, then tap it again.'
      : 'That change wasn’t saved on this device. Tap it again.',
    undefined,
    `task|${task.id}`,
  );
}

/**
 * Tick a task or open it again, with its toast (P2-TaskTickStates): "<Task> done", the project's
 * new count or the goal, an XP chip the first time ever, Undo. Unticking shows no toast.
 */
export async function tickTask(task: Task, opener: HTMLElement | null = null): Promise<void> {
  const wasDone = habits.taskDone(task);
  if (ui.toast?.error && ui.toast.key === `task|${task.id}`) ui.dismissToast();
  const xpBefore = habits.xp.total;
  let gain = wasDone || !habits.settings.game ? 0 : habits.taskGain(task);
  const result = await habits.setTaskDone(task.id, !wasDone);
  if (!result.ok) {
    notSaved(task, wasDone, result.kind);
    return;
  }
  if (wasDone) {
    if (!ui.toast?.error) ui.dismissToast();
    return;
  }
  buzz(TICK_BUZZ);
  const undo = () => {
    void habits.setTaskDone(task.id, false).then((r) => {
      if (!r.ok) notSaved(task, true, r.kind);
    });
  };
  const more = await import('./progress')
    .then((m) => m.afterTap())
    .catch(() => ({ lines: [] as string[], xp: 0 }));
  gain += more.xp;
  const crosses = gain > 0 && levelAt(xpBefore + gain).level > levelAt(xpBefore).level;
  if (crosses)
    await habits.enqueue((db) =>
      setLevelPending(db, levelAt(xpBefore + gain).level, levelAt(xpBefore).level),
    );
  const leveled =
    crosses &&
    (await import('./game-write')
      .then((m) => m.levelUpFor(xpBefore, gain, opener))
      .catch(() => false));
  if (!habits.ready) return;
  if (leveled) ui.holdToast(`${task.title} done`, lineFor(task), undo, gain, more.lines);
  else ui.showToast(`${task.title} done`, lineFor(task), undo, gain, more.lines);
}
