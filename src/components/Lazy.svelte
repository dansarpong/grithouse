<script lang="ts">
  import type { Component } from 'svelte';
  import { focusIfPending } from '../lib/focus';
  import { chunkLoaded, reloadOnce } from '../lib/reload';
  import { ui } from '../lib/ui.svelte';
  import Sheet from './Sheet.svelte';
  import SheetFailed from './SheetFailed.svelte';

  /** A screen or sheet loaded when first needed, so Today's JavaScript stays small. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type Loaded = Promise<{ default: Component<any> }>;
  /** A sheet never reloads the page behind it: it opens with this title and says it couldn't load. */
  type SheetInfo = { title: string; closeLabel?: string; modal?: boolean };
  let { load, sheet, ...props }: { load: () => Loaded; sheet?: SheetInfo; [k: string]: unknown } =
    $props();
  let offline = $state(false);
  const loaded = $derived(
    load().then(
      (m) => {
        if (m?.default !== undefined) chunkLoaded();
        return m;
      },
      (e) => {
        offline = !navigator.onLine;
        if (!sheet && !reloadOnce()) ui.loadFailed = { offline };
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
  {#if sheet}
    <Sheet title={sheet.title} closeLabel={sheet.closeLabel} modal={sheet.modal}>
      <SheetFailed {offline} />
    </Sheet>
  {/if}
{/await}
