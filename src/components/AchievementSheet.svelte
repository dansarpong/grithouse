<script lang="ts">
  import { router } from '../lib/router.svelte';
  import { ui } from '../lib/ui.svelte';
  import Sheet from './Sheet.svelte';

  const detail = $derived(ui.achievement);
</script>

{#if detail}
  <Sheet title={detail.title}>
    <div class="ach-sheet">
      {#each detail.lines as line (line)}
        <span class="ach-sheet-line num">{line}</span>
      {/each}
      {#if detail.link}
        {@const link = detail.link}
        <a
          class="btn-text"
          href={link.to}
          onclick={(e) => {
            router.click(e, link.to);
            if (e.defaultPrevented) ui.close();
          }}
        >
          {link.label}
        </a>
      {/if}
    </div>
  </Sheet>
{/if}
