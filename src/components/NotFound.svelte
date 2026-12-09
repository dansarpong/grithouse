<script lang="ts">
  import { daysLeft, PURGE_AFTER_DAYS } from '../core';
  import { moreDaysText } from '../lib/deleted-text';
  import { habits } from '../lib/habits.svelte';
  import { router } from '../lib/router.svelte';
  import { ui } from '../lib/ui.svelte';
  import AppShell from './AppShell.svelte';
  import Icon from './Icon.svelte';

  let { kind, id }: { kind: 'task' | 'project'; id: string } = $props();

  const gone = $derived(kind === 'task' ? habits.deletedTask(id) : habits.deletedProject(id));
  const name = $derived(gone ? ('title' in gone ? gone.title : gone.name) : '');
  const days = $derived.by(() => {
    const seen = habits.deletedSeen[`${kind}:${id}`] ?? null;
    const left =
      seen === null ? PURGE_AFTER_DAYS : daysLeft(seen, new Date(Date.now() + habits.serverOffset));
    return left;
  });

  const forText = $derived(moreDaysText(days));

  $effect(() => {
    ui.nameOverride = 'Not found';
    return () => (ui.nameOverride = null);
  });

  function openDeleted(e: MouseEvent) {
    ui.focusDeleted = `${kind}:${id}`;
    router.click(e, '/settings/deleted');
  }
</script>

<AppShell title="Not found" back={{ label: 'Tasks', to: '/tasks' }} sub bare>
  <div class="page-body" style="display: flex; flex-direction: column; gap: 16px;">
    <Icon name="tasks" size={32} stroke={2} />
    {#if gone}
      <h1 class="title2" tabindex="-1">This {kind} was deleted.</h1>
      <p class="body" style="font-size: 0.875rem;">
        “{name}” is in Recently deleted {forText}. Restore it to bring it back.
      </p>
      <a
        class="btn btn-primary"
        style="justify-content: center;"
        href="/settings/deleted"
        onclick={openDeleted}
      >
        <span>Open Recently deleted</span>
      </a>
    {:else}
      <h1 class="title2" tabindex="-1">This {kind} isn’t here.</h1>
      <p class="body" style="font-size: 0.875rem;">
        It may have been deleted for good, or it belongs to another account.
      </p>
      <a
        class="btn btn-primary"
        style="justify-content: center;"
        href="/tasks"
        onclick={(e) => router.click(e, '/tasks')}
      >
        <span>Go to Tasks</span>
      </a>
    {/if}
  </div>
</AppShell>
