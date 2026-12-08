<script lang="ts">
  import { onMount } from 'svelte';
  import { retry } from '../lib/reload';
  import Icon from './Icon.svelte';

  let { offline }: { offline: boolean } = $props();
  let button: HTMLElement | undefined = $state();

  onMount(() => {
    setTimeout(() => button?.focus());
  });
</script>

<div class="sheet-fail" role="alert">
  <Icon name="alert" size={22} />
  <div>
    <span class="sf-title">
      {offline ? 'This isn’t on this device yet.' : 'This couldn’t load.'}
    </span>
    <span class="sf-line">
      {offline
        ? 'Connect to the internet, then try again.'
        : 'Something went wrong while downloading it. Try again in a moment.'}
    </span>
  </div>
</div>
<button class="btn btn-primary" type="button" bind:this={button} onclick={retry}>
  <span>Try again</span>
</button>
