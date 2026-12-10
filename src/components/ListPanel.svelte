<script lang="ts">
  import { untrack } from 'svelte';
  import { lists } from '../lib/lists.svelte';
  import { askToLeave } from '../lib/task-nav';
  import { ui } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';
  import ListItemForm from './ListItemForm.svelte';

  let { id, onclose }: { id: string; onclose: () => void } = $props();

  let opened = $state(untrack(() => !!lists.get(id)));
  $effect(() => {
    if (lists.get(id)) opened = true;
  });
  const item = $derived(lists.get(id) ?? lists.deletedItem(id));
  const show = $derived(!!item && (opened || !!lists.get(id)));

  $effect(() => {
    if (lists.settled && !show) onclose();
  });

  $effect(() => {
    if (!show || !item) return;
    ui.nameOverride = item.title;
    return () => {
      ui.nameOverride = null;
    };
  });

  let dirty = $state(false);
  function request() {
    if (
      !askToLeave(
        dirty,
        onclose,
        null,
        'Your changes to this ' + (item?.list === 'reading' ? 'book' : 'idea') + ' will be lost.',
      )
    )
      onclose();
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key !== 'Escape' || ui.panel) return;
    request();
  }
</script>

<svelte:window {onkeydown} />

{#if show && item}
  <aside class="sheet task-panel" aria-label={item.list === 'reading' ? 'Book' : 'Idea'}>
    <div class="sheet-head">
      <div class="sheet-title"><h2 class="title2">{item.title}</h2></div>
      <button class="close" type="button" aria-label="Close" onclick={request}>
        <Icon name="close" size={22} />
      </button>
    </div>
    {#key item.id}
      <ListItemForm itemId={item.id} leave={onclose} bind:dirty />
    {/key}
  </aside>
{/if}
