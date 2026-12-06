<script lang="ts">
  import type { Component } from 'svelte';
  import { focusIfPending } from '../lib/focus';

  /** A screen or sheet loaded when first needed, so Today's JavaScript stays small. */
  let { load }: { load: () => Promise<{ default: Component }> } = $props();
  const loaded = $derived(load());

  function mounted(_node: HTMLElement) {
    void _node;
    focusIfPending();
  }
</script>

{#await loaded then m}
  <m.default />
  <span hidden use:mounted></span>
{/await}
