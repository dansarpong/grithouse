<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { activeProjects, addDays, MAX_TASK_NOTES, MAX_TASK_TITLE, type Task } from '../core';
  import { failureKind, habits } from '../lib/habits.svelte';
  import { router } from '../lib/router.svelte';
  import { doneLabel } from '../lib/task-text';
  import { deleteFailed, undoDelete } from '../lib/task-nav';
  import { tickTask } from '../lib/task-tick';
  import { ui } from '../lib/ui.svelte';
  import FieldError from './FieldError.svelte';
  import Icon from './Icon.svelte';

  let {
    taskId,
    notesDirty = $bindable(false),
    leave,
  }: { taskId: string; notesDirty?: boolean; leave: () => void } = $props();

  const live = $derived(habits.task(taskId) ?? habits.deletedTask(taskId));
  const deletedElsewhere = $derived(!habits.task(taskId) && !!habits.deletedTask(taskId));
  // The fields start from the task as stored (or from the draft kept while a project was made).
  const first = untrack(() => habits.task(taskId)) as Task;
  const draft = untrack(() => (ui.taskDraft?.id === taskId ? ui.taskDraft : null));
  ui.taskDraft = null;
  const today = untrack(() => habits.today);

  let title = $state(draft?.title ?? first.title);
  let notes = $state(draft?.notes ?? first.notes ?? '');
  let high = $state(draft?.high ?? first.priority === 'high');
  let projectId = $state<string | null>(first.project_id);
  let goalId = $state<string | null>(first.goal_id);
  let mode = $state<'none' | 'today' | 'tomorrow' | 'pick'>(
    draft?.mode ??
      (first.due_on === null
        ? 'none'
        : first.due_on === today
          ? 'today'
          : first.due_on === addDays(today, 1)
            ? 'tomorrow'
            : 'pick'),
  );
  let picked = $state(draft?.picked ?? first.due_on ?? '');
  if (ui.afterProject) {
    projectId = ui.afterProject;
    ui.afterProject = null;
  }
  const dropGone = () => {
    if (projectId !== null && !habits.project(projectId)) projectId = null;
    if (goalId !== null && !habits.goal(goalId)) goalId = null;
  };
  dropGone();
  const goneGoal = $derived(first.goal_id !== null && !habits.goal(first.goal_id));

  let titleInvalid = $state(false);
  let saveError = $state<'full' | 'other' | null>(null);
  let saving = false;
  let titleField: HTMLTextAreaElement | undefined = $state();
  let dateField: HTMLInputElement | undefined = $state();

  $effect(() => {
    notesDirty = notes !== (first.notes ?? '');
  });

  const project = $derived(projectId ? habits.project(projectId) : undefined);
  const goal = $derived(goalId ? habits.goal(goalId) : undefined);
  const projectGoal = $derived(project?.goal_id ? habits.goal(project.goal_id) : undefined);

  function due(): string | null {
    if (mode === 'today') return today;
    if (mode === 'tomorrow') return addDays(today, 1);
    if (mode === 'pick') return picked || null;
    return null;
  }

  async function choose(m: typeof mode) {
    mode = m;
    if (m === 'pick') {
      await tick();
      dateField?.focus();
    }
  }

  function oneLine(e: Event) {
    if (/[\r\n]/.test(title)) title = title.replace(/\s*[\r\n]+\s*/g, ' ');
    titleInvalid = false;
    void e;
  }

  async function save(e: Event) {
    e.preventDefault();
    if (saving) return;
    if (title.trim() === '') {
      titleInvalid = true;
      await tick();
      titleField?.focus();
      return;
    }
    saving = true;
    saveError = null;
    try {
      const saved = await habits.saveTask(taskId, {
        title,
        notes,
        due_on: due(),
        priority: high ? 'high' : 'normal',
        project_id: projectId,
        goal_id: projectId ? null : goalId,
      });
      if (!saved) throw new Error('gone');
      notesDirty = false;
      leave();
    } catch (err) {
      saveError = failureKind(err);
    } finally {
      saving = false;
    }
  }

  async function remove() {
    let gone: Task | null;
    try {
      gone = await habits.deleteTask(taskId);
    } catch (e) {
      deleteFailed(live?.title ?? 'This task', e);
      return;
    }
    if (!gone) return;
    notesDirty = false;
    ui.showToast(
      `${gone.title} deleted`,
      'Find it in Recently deleted',
      undoDelete(gone.title, () => habits.restoreTask(gone.id)),
    );
    leave();
  }

  function pickProject(opener: HTMLElement) {
    ui.picker = {
      title: 'Project',
      options: [
        { id: null, label: 'None' },
        ...activeProjects(habits.projects).map((p) => ({ id: p.id, label: p.name })),
      ],
      value: projectId,
      onpick: (id) => (projectId = id),
      empty: activeProjects(habits.projects).length === 0 ? 'No projects yet.' : undefined,
      link: {
        label: 'New project',
        run: () => {
          ui.taskDraft = { id: taskId, title, notes, high, mode, picked };
          ui.afterProjectFor = taskId;
          router.go('/projects/new');
        },
      },
    };
    ui.toggle('picker', opener);
  }

  function pickGoal(opener: HTMLElement) {
    ui.picker = {
      title: 'Goal',
      options: [
        { id: null, label: 'None' },
        ...habits.activeGoals.map((g) => ({ id: g.id, label: g.name })),
      ],
      value: goalId,
      onpick: (id) => (goalId = id),
      empty: habits.activeGoals.length === 0 ? 'No goals yet.' : undefined,
    };
    ui.toggle('picker', opener);
  }
</script>

{#if live}
  <form class="editor-form task-form" novalidate onsubmit={save}>
    {#if deletedElsewhere}
      <div class="banner plain" role="status">
        <Icon name="alert" />
        <span>This task was deleted on another device. Saving brings it back.</span>
      </div>
    {/if}
    <div class="task-title-row">
      <button
        type="button"
        class="task-check"
        aria-pressed={habits.taskDone(live)}
        aria-label={habits.taskDone(live) ? 'Done. Mark not done' : 'Mark done'}
        onclick={(e) => tickTask(live, e.currentTarget)}
      >
        <span class="task-circle" class:on={habits.taskDone(live)}>
          {#if habits.taskDone(live)}<Icon name="tick" size={14} stroke={3} />{/if}
        </span>
      </button>
      <div class="field task-title-field">
        <label for="te-title">Title</label>
        <textarea
          id="te-title"
          rows="1"
          maxlength={MAX_TASK_TITLE}
          class:done={habits.taskDone(live)}
          aria-invalid={titleInvalid ? 'true' : undefined}
          aria-describedby={titleInvalid ? 'te-title-err' : undefined}
          bind:value={title}
          bind:this={titleField}
          oninput={oneLine}
          onkeydown={(e) => {
            if (e.key === 'Enter') e.preventDefault();
          }}></textarea>
        {#if titleInvalid}<FieldError id="te-title-err" text="Give the task a title." />{/if}
        {#if habits.taskDone(live) && live.completed_on}
          <span class="hint">
            {doneLabel(live.completed_on, today)}. Tap the circle to reopen it.
          </span>
        {/if}
      </div>
    </div>

    <div class="field" style="gap: 6px;">
      <span class="field-label" id="te-due-l">Due</span>
      <div role="group" aria-labelledby="te-due-l" class="segmented compact stack-tabs">
        {#each [['none', 'None'], ['today', 'Today'], ['tomorrow', 'Tomorrow'], ['pick', 'Pick a day']] as const as [m, label] (m)}
          <button type="button" aria-pressed={mode === m} onclick={() => choose(m)}>{label}</button>
        {/each}
      </div>
      {#if mode === 'pick'}
        <input
          type="date"
          aria-label="Due date"
          min="2000-01-01"
          max="9999-12-31"
          bind:value={picked}
          bind:this={dateField}
        />
      {/if}
    </div>

    <div class="switch-row" style="border-bottom: 0; padding: 0;">
      <div class="switch-text">
        <label for="te-high" id="te-high-l" class="row-title">High priority</label>
      </div>
      <button
        id="te-high"
        type="button"
        class="switch"
        role="switch"
        aria-labelledby="te-high-l"
        aria-checked={high}
        onclick={() => (high = !high)}
      >
        <span></span>
      </button>
    </div>

    <div class="row-box">
      <button
        type="button"
        class="list-row"
        aria-haspopup="dialog"
        onclick={(e) => pickProject(e.currentTarget)}
      >
        <span class="row-main"><span class="row-title">Project</span></span>
        <span class="row-right">{project ? project.name : 'None'}</span>
        <Icon name="chevron-right" size={18} />
      </button>
      {#if project}
        <div class="list-row" style="border-bottom: 0;">
          <span class="row-main">
            <span class="row-title">Goal</span>
            <span class="row-sub">From its project</span>
          </span>
          <span class="row-right">{projectGoal ? projectGoal.name : 'None'}</span>
        </div>
      {:else}
        <button
          type="button"
          class="list-row"
          style="border-bottom: 0;"
          aria-haspopup="dialog"
          onclick={(e) => pickGoal(e.currentTarget)}
        >
          <span class="row-main">
            <span class="row-title">Goal</span>
            {#if goneGoal && !goal}<span class="row-sub">Its goal was deleted.</span>{/if}
          </span>
          <span class="row-right">{goal ? goal.name : 'None'}</span>
          <Icon name="chevron-right" size={18} />
        </button>
      {/if}
    </div>

    <div class="field">
      <label for="te-notes">Notes</label>
      <textarea
        id="te-notes"
        class="notes"
        rows="3"
        maxlength={MAX_TASK_NOTES}
        placeholder="Optional"
        bind:value={notes}></textarea>
    </div>

    <div class="editor-actions">
      {#if saveError}
        <div class="banner plain fail-banner" role="alert">
          <Icon name="alert" />
          <span>
            {#if saveError === 'full'}
              This task wasn’t saved: this device is out of storage. Free up some space, then tap
              Save task again.
            {:else}
              This task couldn’t be saved on this device. Tap Save task to try again.
            {/if}
          </span>
        </div>
      {/if}
      <button class="btn btn-primary" type="submit" style="justify-content: center;">
        <span>Save task</span>
      </button>
      <button type="button" class="btn-text" onclick={remove}>Delete task</button>
    </div>
  </form>
{/if}
