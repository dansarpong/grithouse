<script lang="ts">
  import { untrack } from 'svelte';
  import { habits } from '../lib/habits.svelte';
  import { askToLeave } from '../lib/task-nav';
  import { ui } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';
  import TaskForm from './TaskForm.svelte';

  let { id, onclose }: { id: string; onclose: () => void } = $props();

  let notesDirty = $state(false);
  let opened = $state(untrack(() => !!habits.task(id)));
  $effect(() => {
    if (habits.task(id)) opened = true;
  });
  const task = $derived(habits.task(id) ?? habits.deletedTask(id));
  const show = $derived(!!task && (opened || !!habits.task(id)));

  $effect(() => {
    if (habits.ready && !show) onclose();
  });

  function request() {
    if (!askToLeave(notesDirty, onclose, null)) onclose();
  }

  // Esc closes the panel like Back.
  function onkeydown(e: KeyboardEvent) {
    if (e.key !== 'Escape' || ui.panel) return;
    request();
  }
</script>

<svelte:window {onkeydown} />

{#if show && task}
  <aside class="sheet task-panel" aria-label="Task">
    <div class="sheet-head">
      <div class="sheet-title"><h2 class="title2">Task</h2></div>
      <button class="close" type="button" aria-label="Close" onclick={request}>
        <Icon name="close" size={22} />
      </button>
    </div>
    {#key task.id}
      <TaskForm taskId={task.id} bind:notesDirty leave={onclose} />
    {/key}
  </aside>
{/if}
