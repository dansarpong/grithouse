<script lang="ts">
  import { ui } from '../lib/ui.svelte';
  import Sheet from './Sheet.svelte';

  const c = $derived(ui.confirm);
  let busy = false;

  async function primary() {
    if (!c || busy) return;
    busy = true;
    const run = c.primary.run;
    ui.confirm = null;
    ui.panel = null;
    try {
      await run();
    } finally {
      busy = false;
    }
  }

  function secondary() {
    const run = c?.secondary.run;
    ui.confirm = null;
    ui.close();
    run?.();
  }
</script>

{#if c}
  <Sheet title={c.title} modal>
    <p class="body" style="margin: 0;">{c.text}</p>
    <button type="button" class="btn btn-primary btn-center" onclick={primary}>
      <span>{c.primary.label}</span>
    </button>
    <button type="button" class="btn btn-secondary" onclick={secondary}>
      <span>{c.secondary.label}</span>
    </button>
  </Sheet>
{/if}
