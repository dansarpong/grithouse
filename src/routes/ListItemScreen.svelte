<script lang="ts">
  import { untrack } from 'svelte';
  import AppShell from '../components/AppShell.svelte';
  import ListGone from '../components/ListGone.svelte';
  import ListItemForm from '../components/ListItemForm.svelte';
  import ListsOff from '../components/ListsOff.svelte';
  import NotFound from '../components/NotFound.svelte';
  import { listName } from '../core/lists';
  import { habits } from '../lib/habits.svelte';
  import { lists } from '../lib/lists.svelte';
  import { listRoute } from '../lib/list-route';
  import { askToLeave } from '../lib/task-nav';
  import { router } from '../lib/router.svelte';
  import { ui } from '../lib/ui.svelte';

  const id = $derived(listRoute().itemId);
  const kind = $derived(listRoute().kind);

  $effect(() => {
    if (habits.ready) lists.use();
  });

  let stay = $state(false);
  $effect(() => {
    if (lists.on) stay = true;
  });
  const shown = $derived(lists.on || stay);

  const item = $derived(id ? (lists.get(id) ?? lists.deletedItem(id)) : undefined);
  // An editor opened on a live item stays when another device deletes it (the form says so).
  let opened = $state(untrack(() => !!(id && lists.get(id))));
  $effect(() => {
    if (id && lists.get(id)) opened = true;
  });
  const show = $derived(!!item && (opened || !!(id && lists.get(id))));

  // The page's name is the item's title, as a goal's page uses its name.
  $effect(() => {
    if (!show || !item) return;
    ui.nameOverride = item.title;
    return () => {
      ui.nameOverride = null;
    };
  });

  let dirty = $state(false);

  const leave = () => {
    if (listRoute().itemId) router.go(`/lists/${kind}`);
  };
</script>

{#if !shown && lists.settled}
  <ListsOff {kind} />
{:else if show && item}
  <AppShell
    title={item.title}
    back={{ label: listName(item.list), to: `/lists/${item.list}` }}
    sub
    wide
    guard={() =>
      askToLeave(
        dirty,
        leave,
        null,
        `Your changes to this ${item.list === 'reading' ? 'book' : 'idea'} will be lost.`,
      )}
  >
    <div class="page-body">
      {#key item.id}<ListItemForm itemId={item.id} {leave} bind:dirty />{/key}
    </div>
  </AppShell>
{:else if id && lists.settled}
  {#if item}<ListGone {item} />{:else}<NotFound kind="page" />{/if}
{/if}
