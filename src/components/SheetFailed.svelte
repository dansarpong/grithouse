<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { habits } from '../lib/habits.svelte';
  import { retry } from '../lib/reload';
  import { router } from '../lib/router.svelte';
  import { ui } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';

  let { offline: initial, again }: { offline: boolean; again: () => Promise<void> } = $props();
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

  /** The screen behind holds input that differs from what is stored (names, or an email typed). */
  function unsavedBehind(): boolean {
    const value = (id: string) => (document.getElementById(id) as HTMLInputElement | null)?.value;
    const habit = value('he-name');
    if (habit !== undefined) return habit !== (habits.habit(router.habitId ?? '')?.name ?? '');
    const goal = value('ge-name');
    if (goal !== undefined) return goal !== (habits.goal(router.goalId ?? '')?.name ?? '');
    return !!value('si-email');
  }

  async function onTry() {
    if (busy) return;
    busy = true;
    try {
      await again();
    } catch {
      seenOffline = !navigator.onLine;
      if (!seenOffline) {
        unsaved = unsavedBehind();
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
  <button class="btn btn-primary btn-center" type="button" bind:this={reloadButton} onclick={retry}>
    <span>Reload page</span>
  </button>
  <button class="btn btn-secondary" type="button" onclick={() => ui.close()}>Close</button>
{:else}
  <button
    class="btn btn-primary btn-center"
    type="button"
    aria-busy={busy}
    bind:this={tryButton}
    onclick={onTry}
  >
    <span>{busy ? 'Trying again…' : 'Try again'}</span>
  </button>
{/if}
