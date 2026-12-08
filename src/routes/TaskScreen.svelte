<script lang="ts">
  import { untrack } from 'svelte';
  import AppShell from '../components/AppShell.svelte';
  import NotFound from '../components/NotFound.svelte';
  import TaskForm from '../components/TaskForm.svelte';
  import { habits } from '../lib/habits.svelte';
  import { router } from '../lib/router.svelte';
  import { askToLeave, closeTarget } from '../lib/task-nav';

  const id = $derived(router.taskId);
  const task = $derived(id ? (habits.task(id) ?? habits.deletedTask(id)) : undefined);
  // An editor opened on a live task stays when another device deletes it (the form says so).
  let opened = $state(untrack(() => !!(id && habits.task(id))));
  $effect(() => {
    if (id && habits.task(id)) opened = true;
  });
  const show = $derived(!!task && (opened || !!(id && habits.task(id))));
  let notesDirty = $state(false);

  // Only while this task is still the screen: a delete may already have taken the person away.
  const leave = () => {
    if (router.taskId) router.go(closeTarget());
  };
</script>

{#if show && task}
  <AppShell
    editor
    title="Task"
    back={{ label: 'Tasks', to: closeTarget() }}
    guard={() => askToLeave(notesDirty, leave, null)}
  >
    <div class="page-body">
      {#key task.id}<TaskForm taskId={task.id} bind:notesDirty {leave} />{/key}
    </div>
  </AppShell>
{:else if id}
  <NotFound kind="task" {id} />
{/if}
