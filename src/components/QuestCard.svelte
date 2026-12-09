<script lang="ts">
  import type { QuestView } from '../lib/quest-view';

  let { view }: { view: QuestView } = $props();
</script>

<div class="quest-card" class:done={view.done}>
  <div class="quest-top">
    <span class="quest-title">{view.title}</span>
    <span class="quest-xp num">{view.done ? 'Done · ' : ''}+{view.xp} XP</span>
  </div>
  {#each view.rows as row (row.name)}
    <div class="quest-part">
      <div class="quest-part-row num"><b>{row.name}</b><span>{row.right}</span></div>
      <span class="bar" aria-hidden="true"><i style:width="{row.pct}%"></i></span>
    </div>
  {/each}
  {#if view.more}<span class="quest-note">and {view.more} more</span>{/if}
  {#if view.note}<span class="quest-note">{view.note}</span>{/if}
</div>
