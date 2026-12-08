<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { retry } from '../lib/reload';
  import { ui } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';

  let {
    offline: initial,
    again,
    reloadKey,
  }: { offline: boolean; again: () => Promise<void>; reloadKey: string } = $props();
  let seenOffline = $state<boolean | null>(null);
  const offline = $derived(seenOffline ?? initial);
  let busy = $state(false);
  let second = $state(false);
  let unsaved = $state(false);
  let tryButton: HTMLElement | undefined = $state();
  let reloadButton: HTMLElement | undefined = $state();

  onMount(() => {
    setTimeout(() => tryButton?.focus());
  });

  async function onTry() {
    if (busy) return;
    busy = true;
    try {
      await again();
    } catch {
      seenOffline = !navigator.onLine;
      if (!seenOffline) {
        unsaved = ui.edited;
        second = true;
        await tick();
        reloadButton?.focus();
      }
    }
    busy = false;
  }
</script>

<div class="sheet-fail" role="alert">
  <Icon name="alert" size={22} />
  <div>
    <span class="sf-title">
      {second
        ? 'This still couldn’t load.'
        : offline
          ? 'This isn’t on this device yet.'
          : 'This couldn’t load.'}
    </span>
    <span class="sf-line">
      {second
        ? unsaved
          ? 'Reloading the page usually fixes it, but what you’ve typed on this screen will be cleared.'
          : 'Reloading the page usually fixes it.'
        : offline
          ? 'Connect to the internet, then try again.'
          : 'Something went wrong while downloading it. Try again in a moment.'}
    </span>
  </div>
</div>
{#if second}
  <button
    class="btn btn-primary btn-center"
    type="button"
    bind:this={reloadButton}
    onclick={() => retry(reloadKey)}
  >
    <span>Reload page</span>
  </button>
  <button class="btn btn-secondary" type="button" onclick={() => ui.close()}>Close</button>
{:else}
  <button
    class="btn btn-primary"
    class:btn-center={!busy}
    type="button"
    aria-busy={busy}
    bind:this={tryButton}
    onclick={onTry}
  >
    {#if busy}<span>Trying again…</span><Icon name="sync" class="spin" />{:else}<span>
        Try again
      </span>{/if}
  </button>
{/if}
