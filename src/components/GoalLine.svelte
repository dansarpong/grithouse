<script lang="ts">
  import { router } from '../lib/router.svelte';
  import GoalBar from './GoalBar.svelte';
  import Icon from './Icon.svelte';

  let {
    id,
    name,
    text,
    pct,
    hot = false,
  }: { id: string; name: string; text: string; pct: number; hot?: boolean } = $props();
</script>

{#if text}
  <span class="goal-line">
    <a class="goal-link num" href={`/goals/${id}`} onclick={(e) => router.click(e, `/goals/${id}`)}>
      <Icon name="arrow-right" size={12} stroke={2.5} />
      <span class="gl-name">{name}</span>
      <span class="gl-count">{text}</span>
    </a>
    <GoalBar {pct} {hot} />
  </span>
{/if}
