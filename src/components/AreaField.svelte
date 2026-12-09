<script lang="ts">
  import { MAX_AREAS } from '../core/areas';
  import { habits } from '../lib/habits.svelte';
  import { ui } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';

  /** The "Area" row of the habit and goal editors: hidden while no area exists (#149). */
  let {
    value,
    onpick,
    onnew,
  }: { value: string | null; onpick: (id: string | null) => void; onnew: () => void } = $props();

  const current = $derived(habits.area(value));

  function open(opener: HTMLElement) {
    ui.picker = {
      title: 'Area',
      options: [
        { id: null, label: 'No area' },
        ...habits.areas.map((a) => ({ id: a.id, label: a.name })),
      ],
      value: current ? value : null,
      onpick,
      ...(habits.areas.length >= MAX_AREAS
        ? { empty: 'You have 8 areas, the most there can be.' }
        : { link: { label: 'New area', run: onnew } }),
    };
    ui.toggle('picker', opener);
  }
</script>

{#if habits.areas.length > 0}
  <div class="row-box">
    <button
      type="button"
      class="list-row"
      style="border-bottom: 0;"
      aria-haspopup="dialog"
      onclick={(e) => open(e.currentTarget)}
    >
      <span class="row-main"><span class="row-title">Area</span></span>
      <span class="row-right">{current ? current.name : 'No area'}</span>
      <Icon name="chevron-right" size={18} />
    </button>
  </div>
{/if}
