<script lang="ts">
  import { untrack } from 'svelte';
  import AppShell from '../components/AppShell.svelte';
  import GoalBar from '../components/GoalBar.svelte';
  import Icon from '../components/Icon.svelte';
  import NotFound from '../components/NotFound.svelte';
  import TaskPanel from '../components/TaskPanel.svelte';
  import TaskRow from '../components/TaskRow.svelte';
  import {
    activeProjects,
    closedProjects,
    dueTasks,
    inboxDone,
    inboxTasks,
    openIn,
    projectProgress,
    upcomingGroups,
    type Project,
    type Task,
  } from '../core';
  import { longDate, fromLocalDate } from '../lib/dates';
  import { habits } from '../lib/habits.svelte';
  import { router } from '../lib/router.svelte';
  import { closeTarget } from '../lib/task-nav';
  import { countText, groupHeading, taskSub } from '../lib/task-text';
  import { tickTask } from '../lib/task-tick';
  import { ui } from '../lib/ui.svelte';

  const today = $derived(habits.today);
  const ctx = $derived({ today, projects: habits.projects, goals: habits.goals });
  const tab = $derived(ui.tasksTab);

  const inbox = $derived(inboxTasks(habits.tasks, today));
  const inboxDoneList = $derived(inboxDone(habits.tasks, today));
  const due = $derived(dueTasks(habits.tasks, today));
  const earlier = $derived(due.filter((t) => t.due_on! < today));
  const dueToday = $derived(due.filter((t) => t.due_on === today));
  const groups = $derived(upcomingGroups(habits.tasks, today));
  const active = $derived(activeProjects(habits.projects));
  const closed = $derived(closedProjects(habits.projects));

  const tabs = $derived([
    ['inbox', `Inbox · ${countText(openIn(inbox))}`],
    ['today', `Today · ${countText(openIn(due))}`],
    ['upcoming', 'Upcoming'],
    ['projects', 'Projects'],
  ] as const);

  let showInboxDone = $state(false);
  let showClosed = $state(false);

  const taskId = $derived(router.taskId);
  const panelId = $derived(ui.laptop && taskId && habits.task(taskId) ? taskId : null);
  let seenLive = $state<string | null>(
    untrack(() => (router.taskId && habits.task(router.taskId) ? router.taskId : null)),
  );
  $effect(() => {
    if (taskId && habits.task(taskId)) seenLive = taskId;
  });
  const panelOpen = $derived(
    ui.laptop && taskId && (panelId || seenLive === taskId) ? taskId : null,
  );
  const missingTask = $derived(!!(ui.laptop && taskId && habits.ready && !panelOpen));
  const leavePanel = () => {
    if (router.taskId) router.go(closeTarget());
  };

  const row = (t: Task, opts: Parameters<typeof taskSub>[2]) => taskSub(t, ctx, opts);
</script>

{#snippet taskRows(list: Task[], opts: Parameters<typeof taskSub>[2])}
  <div class="task-group">
    {#each list as t (t.id)}
      <TaskRow task={t} sub={row(t, opts)} ontoggle={(o) => tickTask(t, o)} />
    {/each}
  </div>
{/snippet}

{#snippet empty(title: string, line?: string)}
  <div class="empty-note">
    <span class="empty-note-title">{title}</span>
    {#if line}<span class="empty-note-line">{line}</span>{/if}
  </div>
{/snippet}

{#snippet projectCard(p: Project)}
  {@const prog = projectProgress(p, habits.tasks)}
  {@const goal = p.goal_id ? habits.goal(p.goal_id) : undefined}
  <a
    class="project-card"
    href={`/projects/${p.id}`}
    onclick={(e) => router.click(e, `/projects/${p.id}`)}
  >
    <span class="project-line">
      <span class="project-name">{p.name}</span>
      <span class="num project-count">
        {prog.total ? `${prog.done} of ${prog.total} done` : 'No tasks yet'}
      </span>
    </span>
    <GoalBar pct={prog.pct} />
    {#if goal}
      <span class="project-goal"><Icon name="goals" size={12} stroke={2} />{goal.name}</span>
    {/if}
  </a>
{/snippet}

{#if missingTask && taskId}
  <NotFound kind="task" id={taskId} />
{:else}
  <AppShell title="Tasks" wide>
    <div class="page-body tasks-page" style="display: flex; flex-direction: column; gap: 16px;">
      <div role="group" aria-label="Tasks" class="segmented compact stack-tabs tabs-max">
        {#each tabs as [id, label] (id)}
          <button type="button" aria-pressed={tab === id} onclick={() => (ui.tasksTab = id)}>
            {label}
          </button>
        {/each}
      </div>

      {#if tab === 'inbox'}
        {#if inbox.length}
          <div class="task-list">
            <div class="section-head"><span class="label">Inbox</span></div>
            {@render taskRows(inbox, { captured: true })}
            <span class="tip" style="padding-top: 10px;">
              Open a task to give it a date, a priority, a project or a goal.
            </span>
          </div>
        {:else}
          {@render empty('Inbox is clear.', 'Anything you capture with + lands here.')}
        {/if}
        {#if inboxDoneList.length}
          <div class="task-list">
            <button
              type="button"
              class="btn-text done-toggle"
              aria-expanded={showInboxDone}
              onclick={() => (showInboxDone = !showInboxDone)}
            >
              Done · {inboxDoneList.length}
            </button>
            {#if showInboxDone}{@render taskRows(inboxDoneList, {})}{/if}
          </div>
        {/if}
      {:else if tab === 'today'}
        {#if due.length === 0}
          {@render empty('Nothing due today.')}
        {/if}
        {#if earlier.length}
          <div class="task-list">
            <div class="section-head"><span class="label">Earlier</span></div>
            {@render taskRows(earlier, { where: true })}
          </div>
        {/if}
        {#if dueToday.length}
          <div class="task-list">
            <div class="section-head">
              <span class="label">Today</span>
              <span class="label muted">{longDate(fromLocalDate(today))}</span>
            </div>
            {@render taskRows(dueToday, { where: true, date: 'never' })}
          </div>
        {/if}
      {:else if tab === 'upcoming'}
        {#if groups.length === 0}
          {@render empty('Nothing coming up.', 'Give a task a date to see it here.')}
        {/if}
        {#each groups as g (g.day ?? 'later')}
          <div class="task-list">
            <div class="section-head">
              <span class="label">{g.day ? groupHeading(g.day, today) : 'Later'}</span>
            </div>
            {@render taskRows(g.tasks, { where: true, date: g.day ? 'never' : 'always' })}
          </div>
        {/each}
      {:else}
        {#if active.length === 0}
          {@render empty(
            'No projects yet.',
            'A project groups tasks towards one result, like “Sync engine”.',
          )}
        {:else}
          <div class="task-list">
            <div class="section-head"><span class="label">Projects</span></div>
            {#each active as p (p.id)}{@render projectCard(p)}{/each}
          </div>
        {/if}
        <a
          class="btn btn-secondary"
          href="/projects/new"
          onclick={(e) => router.click(e, '/projects/new')}
        >
          <Icon name="plus" size={18} /><span>New project</span>
        </a>
        {#if closed.length}
          <div class="task-list">
            <button
              type="button"
              class="btn-text done-toggle"
              aria-expanded={showClosed}
              onclick={() => (showClosed = !showClosed)}
            >
              Done and archived · {closed.length}
            </button>
            {#if showClosed}{#each closed as p (p.id)}{@render projectCard(p)}{/each}{/if}
          </div>
        {/if}
      {/if}
    </div>
  </AppShell>

  {#if panelOpen}
    <TaskPanel id={panelOpen} onclose={leavePanel} />
  {/if}
{/if}
