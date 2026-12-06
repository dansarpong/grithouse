<script lang="ts">
  import { onMount } from 'svelte';
  import { auth } from '../lib/auth.svelte';
  import { status } from '../lib/status.svelte';
  import Sheet from './Sheet.svelte';

  // The relative times ("In 2 min", "2 min ago") move while the sheet is open.
  let now = $state(Date.now());
  onMount(() => {
    const timer = setInterval(() => (now = Date.now()), 1000);
    return () => clearInterval(timer);
  });

  const view = $derived(status.view(auth.identity?.email ?? '', now));
</script>

<Sheet title={view.title} icon={view.icon}>
  <p class="body">{view.body}</p>
  <div class="facts">
    {#each view.facts as [label, value] (label)}
      <div class="fact"><span>{label}</span><span>{value}</span></div>
    {/each}
  </div>
</Sheet>
