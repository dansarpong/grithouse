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
  let failedUrl: string | undefined;
  let recovered = $state.raw<Awaited<Loaded> | null>(null);
  const loaded = $derived(
    load().then(
      (m) => {
        if (m?.default !== undefined) chunkLoaded(String(load));
        return m;
      },
      (e) => {
        offline = !navigator.onLine;
        failedUrl = /https?:\/\/[^\s"')]+\.js/.exec(String(e?.message))?.[0];
        if (!sheet && !reloadOnce(String(load))) ui.loadFailed = { offline, key: String(load) };
        throw e;
      },
    ),
  );

  /** Fetch the sheet's code again in place: the plain import first (the service worker can answer it), then under a fresh URL because a browser can remember a failed import. */
  async function again() {
    let m;
    try {
      m = await load();
    } catch (e) {
      if (!failedUrl) throw e;
      // Bypassing Vite's preload wrapper skips CSS preloads: fine while lazy chunks have no CSS of their own.
      m = await import(/* @vite-ignore */ `${failedUrl}?retry=${Date.now()}`);
    }
    if (m?.default === undefined) throw new Error('no component');
    recovered = m;
  }

  function mounted(_node: HTMLElement) {
    void _node;
    focusIfPending();
  }
</script>

{#await loaded}
  {#if sheet}
    <Sheet title={sheet.title} closeLabel={sheet.closeLabel} modal={sheet.modal} />
  {/if}
{:then m}
  <m.default {...props} />
  <span hidden use:mounted></span>
{:catch}
  {#if recovered}
    <recovered.default {...props} />
  {:else if sheet}
    <Sheet title={sheet.title} closeLabel={sheet.closeLabel} modal={sheet.modal}>
      <SheetFailed {offline} {again} />
    </Sheet>
  {/if}
{/await}
