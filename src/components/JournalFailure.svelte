<script lang="ts">
  import { router } from '../lib/router.svelte';

  /** When the journal can't open (P2-JournalFailures 02 to 04). */
  let { kind, again = true }: { kind: 'unsupported' | 'newer' | 'damaged'; again?: boolean } =
    $props();
</script>

<div class="jform">
  {#if kind === 'unsupported'}
    <div class="jlead">
      <h2 class="title2">This browser can’t encrypt your journal.</h2>
      <p class="body">
        The journal needs a browser that can encrypt on the device. Open GritHouse in an up-to-date
        Chrome, Safari, Firefox or Edge.
      </p>
    </div>
  {:else if kind === 'newer'}
    <div class="jlead">
      <h2 class="title2">This journal needs a newer GritHouse.</h2>
      <p class="body">It was set up on a device with a newer version. Update to open it here.</p>
    </div>
    <button class="btn btn-primary" type="button" onclick={() => location.reload()}>
      <span>Update</span>
    </button>
  {:else}
    <div class="jlead">
      <h2 class="title2">Your journal can’t be opened.</h2>
      <p class="body">
        Its key check is damaged. If another device still opens your journal, change the passphrase
        there to repair it. Otherwise you can start again.
      </p>
    </div>
    {#if again}
      <a
        class="btn-text jlink"
        href="/journal/forgot"
        onclick={(e) => router.click(e, '/journal/forgot')}
      >
        Start again
      </a>
    {/if}
  {/if}
</div>
