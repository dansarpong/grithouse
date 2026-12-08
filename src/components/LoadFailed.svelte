<script lang="ts">
  import { onMount } from 'svelte';
  import { auth } from '../lib/auth.svelte';
  import { retry } from '../lib/reload';
  import { router } from '../lib/router.svelte';
  import { ui } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';

  const offline = $derived(ui.loadFailed?.offline ?? false);
  const signedIn = $derived(auth.status === 'signed-in');
  let h1: HTMLElement | undefined = $state();

  onMount(() => h1?.focus());
</script>

<main class="load-failed">
  <header class="lf-head"><span class="lf-mark">GritHouse</span></header>
  <div class="lf-body">
    <Icon name="alert" size={32} />
    <h1 class="lf-title" tabindex="-1" bind:this={h1}>
      {offline ? 'This screen isn’t on this device yet.' : 'This screen couldn’t load.'}
    </h1>
    <p class="body">
      {offline
        ? 'GritHouse saves each screen for offline use after it first downloads, and this one hasn’t yet. Connect to the internet, then try again.'
        : 'Something went wrong while downloading it. Try again in a moment.'}
    </p>
    <div class="lf-actions">
      <button
        class="btn btn-primary btn-center"
        type="button"
        onclick={() => retry(ui.loadFailed?.key)}
      >
        <span>Try again</span>
      </button>
      {#if signedIn}
        <a
          class="btn btn-secondary"
          href="/"
          onclick={(e) => {
            ui.loadFailed = null;
            router.click(e, '/');
          }}
        >
          Go to Today
        </a>
      {/if}
    </div>
    {#if signedIn}<span class="tip" style="margin: 0;">
        Nothing you’ve logged is affected.
      </span>{/if}
  </div>
</main>
