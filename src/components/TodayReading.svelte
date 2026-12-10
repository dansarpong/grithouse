<script lang="ts">
  import { habits } from '../lib/habits.svelte';
  import { lists } from '../lib/lists.svelte';
  import { router } from '../lib/router.svelte';
  import ListRow from './ListRow.svelte';

  $effect(() => {
    if (habits.ready) lists.use();
  });

  const now = $derived(lists.section('reading', 'now').slice(0, 3));
</script>

{#if lists.settled && lists.on}
  <div>
    <div class="section-head">
      <span class="label">Reading</span>
      <a
        class="label muted"
        href="/lists/reading"
        onclick={(e) => router.click(e, '/lists/reading')}
      >
        All reading
      </a>
    </div>
    {#if now.length === 0}
      <div class="empty-note">
        <span class="empty-note-title">Nothing being read now.</span>
      </div>
    {:else}
      {#each now as item (item.id)}<ListRow {item} />{/each}
    {/if}
  </div>
{/if}
