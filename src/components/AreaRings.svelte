<script lang="ts">
  import { ringName } from '../lib/freeze-text';
  import { habits } from '../lib/habits.svelte';
  import { router } from '../lib/router.svelte';
  import Ring from './Ring.svelte';

  let { wide = false }: { wide?: boolean } = $props();
</script>

{#if habits.rings.length}
  <div class="rings-box">
    <div class="rings" class:wide role="group" aria-label="Area scores this week">
      {#each habits.rings as { area, score } (area.id)}
        <a
          class="ring"
          href="/areas/{area.id}"
          aria-label={ringName(area.name, score)}
          onclick={(e) => router.click(e, `/areas/${area.id}`)}
        >
          <Ring {score} />
          <span class="ring-name">{area.name}</span>
        </a>
      {/each}
    </div>
  </div>
{/if}
