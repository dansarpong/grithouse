<script lang="ts">
  import { ui } from '../lib/ui.svelte';
  import Sheet from './Sheet.svelte';

  const p = $derived(ui.picker);

  function pick(id: string | null) {
    const onpick = p?.onpick;
    ui.picker = null;
    ui.close();
    onpick?.(id);
  }
</script>

{#if p}
  <Sheet title={p.title} modal>
    {#if p.options.length === 0 || (p.options.length === 1 && p.options[0]!.id === null)}
      {#if p.empty}<p class="body" style="margin: 0;">{p.empty}</p>{/if}
    {/if}
    <div class="capture-picker">
      {#each p.options as o (o.id ?? 'none')}
        <label class="radio-row">
          <input
            type="radio"
            name="picker"
            checked={p.value === o.id}
            onchange={() => pick(o.id)}
          />
          <span>{o.label}</span>
        </label>
      {/each}
    </div>
    {#if p.link}
      {@const link = p.link}
      <button
        type="button"
        class="btn-text"
        onclick={() => {
          ui.picker = null;
          ui.close();
          link.run();
        }}
      >
        {link.label}
      </button>
    {/if}
  </Sheet>
{/if}
