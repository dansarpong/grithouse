<script lang="ts">
  import type { Component } from 'svelte';
  import { focusIfPending } from '../lib/focus';
  import { chunkLoaded, reloadOnce } from '../lib/reload';

  /** A screen or sheet loaded when first needed, so Today's JavaScript stays small. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type Loaded = Promise<{ default: Component<any> }>;
  let { load, ...props }: { load: () => Loaded; [k: string]: unknown } = $props();
  const loaded = $derived(
    load().then(
      (m) => {
        chunkLoaded();
        return m;
      },
      (e) => {
        reloadOnce();
        throw e;
      },
    ),
  );

  function mounted(_node: HTMLElement) {
    void _node;
    focusIfPending();
  }
</script>

{#await loaded then m}
  <m.default {...props} />
  <span hidden use:mounted></span>
{:catch}
  <span hidden></span>
{/await}
