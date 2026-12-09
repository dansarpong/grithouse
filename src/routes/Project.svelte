<script lang="ts">
  import Lazy from '../components/Lazy.svelte';
  import NotFound from '../components/NotFound.svelte';
  import AppShell from '../components/AppShell.svelte';
  import GoalBar from '../components/GoalBar.svelte';
  import Icon from '../components/Icon.svelte';
  import StatusTag from '../components/StatusTag.svelte';
  import TaskRow from '../components/TaskRow.svelte';
  import { projectProgress, projectTasks } from '../core';
  import { failureKind, habits } from '../lib/habits.svelte';
  import { router } from '../lib/router.svelte';
  import { taskSub } from '../lib/task-text';
  import { tickTask } from '../lib/task-tick';
  import { ui } from '../lib/ui.svelte';

  const project = $derived(router.projectId ? habits.project(router.projectId) : undefined);
  const prog = $derived(project ? projectProgress(project, habits.tasks) : null);
  const lists = $derived(project ? projectTasks(project.id, habits.tasks, habits.today) : null);
  const goal = $derived(project?.goal_id ? habits.goal(project.goal_id) : undefined);
  const ctx = $derived({ today: habits.today, projects: habits.projects, goals: habits.goals });
  let showAll = $state(false);
  const doneShown = $derived(lists ? (showAll ? lists.done : lists.done.slice(0, 5)) : []);
  const allDone = $derived(!!prog && prog.total > 0 && lists?.open.length === 0);

  const missing = $derived(habits.ready && !project && !!router.projectId);
  $effect(() => () => (ui.taskPanel = null));

  async function markDone() {
    if (!project) return;
    try {
      await habits.updateProject(project.id, {
        name: project.name,
        goal_id: project.goal_id,
        status: 'done',
      });
    } catch (e) {
      ui.showError(
        `${project.name} wasn’t marked done`,
        failureKind(e) === 'full'
          ? 'This device is out of storage. Free up some space, then tap it again.'
          : 'That change wasn’t saved on this device. Tap it again.',
      );
    }
  }
</script>

{#snippet lead()}
  {#if goal}
    <a
      class="project-goal-link"
      href={`/goals/${goal.id}`}
      onclick={(e) => router.click(e, `/goals/${goal.id}`)}
    >
      <Icon name="goals" size={14} stroke={2} />{goal.name}
    </a>
    {#if habits.statusOf(goal) === 'achieved' || habits.statusOf(goal) === 'dropped'}<StatusTag
        status={habits.statusOf(goal)}
      />{/if}
  {:else if project?.goal_id}
    <span class="hint">Its goal was deleted.</span>
  {/if}
{/snippet}

{#snippet actions()}
  <a
    class="btn btn-secondary"
    href={`/projects/${project!.id}/edit`}
    onclick={(e) => router.click(e, `/projects/${project!.id}/edit`)}
  >
    <span>Edit project</span>
  </a>
  <button
    type="button"
    class="btn btn-secondary"
    onclick={(e) => ui.openCapture(e.currentTarget, project!.id)}
  >
    <Icon name="plus" size={18} /><span>Add task</span>
  </button>
{/snippet}

{#snippet side()}
  <div class="aside-stack project-actions">{@render actions()}</div>
{/snippet}

{#if missing && router.projectId}
  <NotFound kind="project" id={router.projectId} />
{:else if project && prog && lists}
  <AppShell title={project.name} back={{ label: 'Tasks', to: '/tasks' }} sub {lead} aside={side}>
    <div class="page-body" style="display: flex; flex-direction: column; gap: 16px;">
      <div class="project-count-block">
        <div class="project-big">
          <span class="num project-n">{prog.done}</span>
          <span class="num project-of">
            {prog.total ? `/ ${prog.total} tasks done` : 'tasks yet'}
          </span>
        </div>
        <GoalBar pct={prog.pct} tall={8} />
      </div>
      <div class="project-actions phone-only">{@render actions()}</div>
      {#if allDone && project.status === 'open'}
        <div class="banner">
          <Icon name="tick" />
          <span>Every task here is done.</span>
          <button type="button" onclick={markDone}>Mark project done</button>
        </div>
      {/if}
      {#if lists.open.length}
        <div class="task-list">
          <div class="section-head">
            <span class="label">Open</span><span class="label muted num">{lists.open.length}</span>
          </div>
          {#each lists.open as t (t.id)}
            <TaskRow
              task={t}
              sub={taskSub(t, ctx, {})}
              ontoggle={(o) => tickTask(t, o)}
              onopen={ui.laptop ? () => (ui.taskPanel = t.id) : undefined}
            />
          {/each}
        </div>
      {/if}
      {#if lists.done.length}
        <div class="task-list">
          <div class="section-head">
            <span class="label">Done</span><span class="label muted num">{lists.done.length}</span>
          </div>
          {#each doneShown as t (t.id)}
            <TaskRow
              task={t}
              sub={taskSub(t, ctx, {})}
              ontoggle={(o) => tickTask(t, o)}
              onopen={ui.laptop ? () => (ui.taskPanel = t.id) : undefined}
            />
          {/each}
          {#if !showAll && lists.done.length > 5}
            <button type="button" class="btn-text done-toggle" onclick={() => (showAll = true)}>
              Show {lists.done.length - 5} more
            </button>
          {/if}
        </div>
      {/if}
    </div>
  </AppShell>
  {#if ui.laptop && ui.taskPanel}
    <Lazy
      load={() => import('../components/TaskPanel.svelte')}
      sheet={{ title: 'Task' }}
      id={ui.taskPanel}
      onclose={() => ui.closeTaskPanel()}
    />
  {/if}
{/if}
