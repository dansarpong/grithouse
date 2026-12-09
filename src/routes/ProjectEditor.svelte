<script lang="ts">
  import { onDestroy, tick, untrack } from 'svelte';
  import AppShell from '../components/AppShell.svelte';
  import FieldError from '../components/FieldError.svelte';
  import Icon from '../components/Icon.svelte';
  import { MAX_PROJECT_NAME, projectProgress, type Project, type ProjectStatus } from '../core';
  import NotFound from '../components/NotFound.svelte';
  import { failureKind, habits } from '../lib/habits.svelte';
  import { router } from '../lib/router.svelte';
  import { deleteFailed, undoDelete } from '../lib/task-nav';
  import { ui } from '../lib/ui.svelte';

  const editingId = $derived(router.projectEditing ? router.projectId : null);
  const existing = untrack(() => (editingId ? habits.project(editingId) : undefined));

  let name = $state(existing?.name ?? '');
  let goalId = $state<string | null>(existing?.goal_id ?? null);
  let status = $state<ProjectStatus>(existing?.status ?? 'open');
  let nameInvalid = $state(false);
  let nameInput: HTMLInputElement | undefined = $state();
  let saving = false;

  let saveError = $state<'full' | 'other' | null>(null);
  const missing = $derived(!!editingId && habits.ready && !existing && !habits.project(editingId));

  const goal = $derived(goalId ? habits.goal(goalId) : undefined);
  // Opened from a Mixed goal's Add projects sheet: Back and Create return to that editor.
  const from = untrack(() =>
    !editingId && ui.areaDraft?.to.startsWith('/goals') ? ui.areaDraft : null,
  );
  onDestroy(() => {
    if (from && ui.areaDraft === from && router.route !== from.to) ui.areaDraft = null;
  });
  const backTo = $derived(
    editingId ? (`/projects/${editingId}` as const) : (from?.to ?? ('/tasks' as const)),
  );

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

  async function save(e: Event) {
    e.preventDefault();
    if (saving) return;
    if (name.trim() === '') {
      nameInvalid = true;
      await tick();
      nameInput?.focus();
      return;
    }
    saving = true;
    saveError = null;
    try {
      if (editingId) {
        await habits.updateProject(editingId, { name, goal_id: goalId, status });
        router.go(`/projects/${editingId}`);
      } else {
        const made = await habits.createProject({ name, goal_id: goalId });
        const task = ui.afterProjectFor;
        ui.afterProjectFor = null;
        if (from) {
          ui.projectMade = made.id;
          router.go(from.to);
        } else if (task) {
          ui.afterProject = made.id;
          router.go(`/tasks/${task}`);
        } else router.go(`/projects/${made.id}`);
      }
    } catch (err) {
      saveError = failureKind(err);
    } finally {
      saving = false;
    }
  }

  function askDelete(opener: HTMLElement) {
    if (!existing) return;
    const n = projectProgress(existing, habits.tasks).total;
    const id = existing.id;
    ui.confirm = {
      title: `Delete ${existing.name}?`,
      text:
        n === 0
          ? 'It has no tasks. You can restore it from Recently deleted for 30 days.'
          : n === 1
            ? 'Its 1 task goes with it. You can restore the project and its task from Recently deleted for 30 days.'
            : `Its ${n} tasks go with it. You can restore the project and its tasks from Recently deleted for 30 days.`,
      primary: {
        label: 'Delete project',
        run: async () => {
          let gone: Project | null;
          try {
            gone = await habits.deleteProject(id);
          } catch (err) {
            deleteFailed(existing.name, err);
            return;
          }
          if (!gone) return;
          ui.tasksTab = 'projects';
          router.go('/tasks');
          ui.showToast(
            `${gone.name} deleted`,
            'Find it in Recently deleted',
            undoDelete(gone.name, () => habits.restoreProject(gone.id)),
          );
        },
      },
      secondary: { label: 'Cancel' },
    };
    ui.toggle('confirm', opener);
  }
</script>

{#if missing && editingId}
  <NotFound kind="project" id={editingId} />
{:else if !editingId || existing}
  <AppShell
    editor
    title={editingId ? 'Edit project' : 'New project'}
    back={{ label: from?.label ?? 'Tasks', to: backTo }}
  >
    <form class="editor-form page-body" novalidate onsubmit={save}>
      <div class="field">
        <label for="pe-name">Name</label>
        <input
          id="pe-name"
          type="text"
          autocomplete="off"
          maxlength={MAX_PROJECT_NAME}
          aria-invalid={nameInvalid ? 'true' : undefined}
          aria-describedby={nameInvalid ? 'pe-name-err' : undefined}
          bind:value={name}
          bind:this={nameInput}
          oninput={() => (nameInvalid = false)}
        />
        {#if nameInvalid}<FieldError id="pe-name-err" text="Give the project a name." />{/if}
      </div>
      <div class="row-box">
        <button
          type="button"
          class="list-row"
          style="border-bottom: 0;"
          aria-haspopup="dialog"
          onclick={(e) => pickGoal(e.currentTarget)}
        >
          <span class="row-main">
            <span class="row-title">Goal</span>
            {#if !editingId}<span class="row-sub">Optional</span>{/if}
          </span>
          <span class="row-right">{goal ? goal.name : 'None'}</span>
          <Icon name="chevron-right" size={18} />
        </button>
      </div>
      {#if editingId}
        <div class="field" style="gap: 6px;">
          <span class="field-label" id="pe-status-l">Status</span>
          <div role="group" aria-labelledby="pe-status-l" class="segmented stack-narrow">
            {#each [['open', 'Active'], ['done', 'Done'], ['archived', 'Archived']] as const as [value, label] (value)}
              <button
                type="button"
                aria-pressed={status === value}
                onclick={() => (status = value)}
              >
                {label}
              </button>
            {/each}
          </div>
        </div>
      {/if}
      <div class="editor-actions">
        {#if saveError}
          <div class="banner plain fail-banner" role="alert">
            <Icon name="alert" />
            <span>
              {#if saveError === 'full'}
                This project wasn’t saved: this device is out of storage. Free up some space, then
                tap {editingId ? 'Save changes' : 'Create project'} again.
              {:else}
                This project couldn’t be saved on this device. Tap {editingId
                  ? 'Save changes'
                  : 'Create project'} to try again.
              {/if}
            </span>
          </div>
        {/if}
        <button class="btn btn-primary" type="submit" style="justify-content: center;">
          <span>{editingId ? 'Save changes' : 'Create project'}</span>
        </button>
        {#if editingId}
          <button type="button" class="btn-text" onclick={(e) => askDelete(e.currentTarget)}>
            Delete project
          </button>
        {/if}
      </div>
    </form>
  </AppShell>
{/if}
