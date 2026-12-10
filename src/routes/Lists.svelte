<script lang="ts">
  import { tick, untrack } from 'svelte';
  import AppShell from '../components/AppShell.svelte';
  import Icon from '../components/Icon.svelte';
  import ListAddSheet from '../components/ListAddSheet.svelte';
  import ListGone from '../components/ListGone.svelte';
  import ListItemScreen from './ListItemScreen.svelte';
  import ListPanel from '../components/ListPanel.svelte';
  import ListRow from '../components/ListRow.svelte';
  import ListsOff from '../components/ListsOff.svelte';
  import NotFound from '../components/NotFound.svelte';
  import ReorderList from '../components/ReorderList.svelte';
  import type { ListItemStatus } from '../core';
  import { listName, openCount, sectionName, thingName } from '../core/lists';
  import { habits } from '../lib/habits.svelte';
  import { lists } from '../lib/lists.svelte';
  import { listRoute } from '../lib/list-route';
  import { router } from '../lib/router.svelte';
  import { status as sync } from '../lib/status.svelte';
  import { ui } from '../lib/ui.svelte';

  const kind = $derived(listRoute().kind);
  const thing = $derived(thingName(kind));

  $effect(() => {
    if (habits.ready) lists.use();
  });

  // A screen of a module switched off elsewhere stays until the person leaves it.
  let stay = $state(false);
  $effect(() => {
    if (lists.on) stay = true;
  });
  const shown = $derived(lists.on || stay);

  const now = $derived(lists.section(kind, 'now'));
  const next = $derived(lists.section(kind, 'next'));
  const finished = $derived(lists.section(kind, 'finished'));
  const total = $derived(now.length + next.length + finished.length);
  const arriving = $derived(total === 0 && lists.deleted.length === 0 && !habits.synced);

  let reordering = $state<ListItemStatus | null>(null);
  let showFinished = $state(false);
  $effect(() => {
    void kind;
    reordering = null;
    showFinished = false;
  });

  const itemId = $derived(listRoute().itemId);
  const panelId = $derived(ui.laptop && itemId && lists.get(itemId) ? itemId : null);
  let seenLive = $state<string | null>(
    untrack(() => {
      const id = listRoute().itemId;
      return id && lists.get(id) ? id : null;
    }),
  );
  $effect(() => {
    if (itemId && lists.get(itemId)) seenLive = itemId;
  });
  const panelOpen = $derived(
    ui.laptop && itemId && (panelId || seenLive === itemId) ? itemId : null,
  );
  const missing = $derived(!!(ui.laptop && itemId && lists.settled && !panelOpen));
  const goneItem = $derived(itemId ? lists.deletedItem(itemId) : undefined);
  const leavePanel = () => {
    if (listRoute().itemId) router.go(`/lists/${kind}`);
  };

  /** Done takes the place of Reorder and returns focus to the section's first row. */
  async function stopReorder(status: ListItemStatus) {
    reordering = null;
    await tick();
    document.querySelector<HTMLElement>(`[aria-labelledby="sec-${status}"] .list-link`)?.focus();
  }

  function add(e: MouseEvent) {
    // On a laptop the panel is one at a time: the open item makes way for the empty one.
    if (listRoute().itemId) router.go(`/lists/${kind}`);
    ui.toggle('list-add', e.currentTarget as HTMLElement);
  }

  $effect(() => {
    if (ui.panel !== 'confirm' && ui.panel !== 'list-add') lists.draft = null;
  });

  const counts = $derived({
    reading: openCount(lists.items, 'reading'),
    ideas: openCount(lists.items, 'ideas'),
  });
  const onlyFinished = $derived(now.length === 0 && next.length === 0 && finished.length > 0);
</script>

{#snippet sectionHead(name: string, status: ListItemStatus, count: number, canReorder: boolean)}
  <div class="section-head">
    <h2 class="label" id={`sec-${status}`}>{name}</h2>
    <span class="label muted list-head-right">
      <span class="num">{count}</span>
      {#if canReorder && count > 1}
        <span aria-hidden="true">·</span>
        {#if reordering === status}
          <button type="button" class="btn-text" onclick={() => stopReorder(status)}>Done</button>
        {:else}
          <button
            type="button"
            class="btn-text"
            aria-label={`Reorder ${name}`}
            onclick={() => (reordering = status)}
          >
            Reorder
          </button>
        {/if}
      {/if}
    </span>
  </div>
{/snippet}

{#snippet section(status: ListItemStatus, rows: typeof now)}
  {#if rows.length}
    <section class="list-section" aria-labelledby={`sec-${status}`}>
      {@render sectionHead(sectionName(kind, status), status, rows.length, true)}
      {#if reordering === status}
        <ReorderList items={rows} section={sectionName(kind, status)} />
      {:else}
        {#each rows as item (item.id)}
          <ListRow {item} selected={itemId === item.id} />
        {/each}
      {/if}
    </section>
  {/if}
{/snippet}

{#if !ui.laptop && itemId}
  <ListItemScreen />
{:else if missing && itemId}
  {#if goneItem}<ListGone item={goneItem} />{:else}<NotFound kind="page" />{/if}
{:else if !shown && lists.settled}
  <ListsOff {kind} />
{:else}
  <AppShell title={listName(kind)} back={{ label: 'More', to: '/more' }} phoneBack wide>
    <div class="page-body lists-page" style="display: flex; flex-direction: column; gap: 16px;">
      {#if !lists.settled}
        <!-- Loading: the title row only. -->
      {:else if arriving}
        <div class="empty-note">
          <h2 class="title2">Getting your lists…</h2>
          <p class="body">
            {sync.online
              ? 'This is the first sync on this device. It takes a moment.'
              : 'Your lists will appear when this device is online.'}
          </p>
        </div>
      {:else}
        <nav aria-label="Lists" class="list-tabs">
          <a
            href="/lists/reading"
            aria-current={kind === 'reading' ? 'page' : undefined}
            onclick={(e) => router.click(e, '/lists/reading')}
          >
            <span class="num">Reading · {counts.reading}</span>
          </a>
          <a
            href="/lists/ideas"
            aria-current={kind === 'ideas' ? 'page' : undefined}
            onclick={(e) => router.click(e, '/lists/ideas')}
          >
            <span class="num">Ideas · {counts.ideas}</span>
          </a>
        </nav>

        {#if total === 0}
          <div class="empty-note">
            <span class="empty-note-title">
              {kind === 'reading' ? 'No books yet.' : 'No ideas yet.'}
            </span>
          </div>
        {:else}
          {#if onlyFinished}
            <div class="empty-note">
              <span class="empty-note-title">
                {kind === 'reading' ? 'Nothing being read now.' : 'Nothing being worked on now.'}
              </span>
            </div>
          {/if}
          {@render section('now', now)}
          {@render section('next', next)}
          {#if finished.length}
            <section class="list-section" aria-labelledby="sec-finished">
              {@render sectionHead(
                sectionName(kind, 'finished'),
                'finished',
                finished.length,
                false,
              )}
              <button
                type="button"
                class="list-finished-toggle"
                aria-expanded={showFinished}
                onclick={() => (showFinished = !showFinished)}
              >
                <Icon name="chevron-down" size={18} />
                <span class="num">
                  {showFinished ? 'Hide finished' : `Show finished · ${finished.length}`}
                </span>
              </button>
              {#if showFinished}
                {#each finished as item (item.id)}
                  <ListRow {item} selected={itemId === item.id} />
                {/each}
              {/if}
            </section>
          {/if}
        {/if}
        <button type="button" class="btn btn-secondary" aria-haspopup="dialog" onclick={add}>
          <Icon name="plus" size={18} /><span>Add {thing}</span>
        </button>
      {/if}
    </div>
  </AppShell>

  {#if panelOpen}
    <ListPanel id={panelOpen} onclose={leavePanel} />
  {/if}
  {#if ui.panel === 'list-add'}
    <ListAddSheet />
  {/if}
{/if}
