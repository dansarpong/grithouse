<script lang="ts">
  import type { ListItem } from '../core';
  import { PURGE_AFTER_DAYS, daysLeft } from '../core';
  import { thingName } from '../core/lists';
  import { moreDaysText } from '../lib/deleted-text';
  import { habits } from '../lib/habits.svelte';
  import { router } from '../lib/router.svelte';
  import { ui } from '../lib/ui.svelte';
  import AppShell from './AppShell.svelte';

  /** A deleted book or idea's address (P1-NotFoundStates 04): it is in Recently deleted. */
  let { item }: { item: ListItem } = $props();

  const thing = $derived(thingName(item.list));
  const days = $derived.by(() => {
    const seen = habits.deletedSeen[`list_item:${item.id}`] ?? null;
    return seen === null
      ? PURGE_AFTER_DAYS
      : daysLeft(seen, new Date(Date.now() + habits.serverOffset));
  });

  $effect(() => {
    ui.nameOverride = item.title;
    ui.noTab = true;
    return () => {
      ui.nameOverride = null;
      ui.noTab = false;
    };
  });

  function openDeleted(e: MouseEvent) {
    ui.focusDeleted = `list_item:${item.id}`;
    router.click(e, '/settings/deleted');
  }
</script>

<AppShell title="Not found" bare nosync>
  <div class="page-body" style="display: flex; flex-direction: column; gap: 16px;">
    <h1 class="title2" tabindex="-1">This {thing} was deleted.</h1>
    <p class="body" style="font-size: 0.875rem;">
      “{item.title}” is in Recently deleted {moreDaysText(days)}. Restore it to bring it back.
    </p>
    <a
      class="btn btn-primary"
      style="justify-content: center;"
      href="/settings/deleted"
      onclick={openDeleted}
    >
      <span>Open Recently deleted</span>
    </a>
  </div>
</AppShell>
