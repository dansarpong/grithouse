<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { journal } from '../lib/journal.svelte';
  import { waitingLine } from '../lib/journal-text';
  import { router } from '../lib/router.svelte';
  import AlertBanner from './AlertBanner.svelte';
  import Icon from './Icon.svelte';
  import JournalLockLine from './JournalLockLine.svelte';
  import Passphrase from './Passphrase.svelte';

  /** The locked journal (P2-JournalUnlock, P2-JournalUnlockStates 01 to 08). */
  let { entry = false, forgot = true }: { entry?: boolean; forgot?: boolean } = $props();

  let value = $state('');
  let shown = $state(false);
  let error = $state('');
  let input = $state<HTMLInputElement>();

  const lead = $derived(
    entry
      ? 'This entry is locked.'
      : journal.newDevice
        ? 'Unlock your journal on this device'
        : 'Your journal is locked.',
  );
  const line = $derived(
    entry
      ? 'Enter your passphrase to read it.'
      : journal.newDevice
        ? journal.count > 0
          ? `It’s encrypted with your passphrase. Enter it once here to read and write. ${waitingLine(journal.count, 'here')}`
          : 'It’s encrypted with your passphrase. Enter it once here to read and write.'
        : waitingLine(journal.count, 'waiting'),
  );

  onMount(() => input?.focus());

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (journal.unlocking) return;
    error = '';
    try {
      await journal.unlock(value);
      value = '';
      shown = false;
    } catch {
      error = 'That isn’t the passphrase. Check it and try again.';
      await tick();
      input?.focus();
      input?.select();
    }
  }
</script>

<form class="jform" onsubmit={submit} novalidate>
  {#if !entry}<JournalLockLine />{/if}
  {#if journal.changedElsewhere}
    <AlertBanner
      icon="key"
      text="Your passphrase was changed on another device. Enter the new one."
    />
  {/if}
  <div class="jlead">
    <h2 class="title2">{lead}</h2>
    <p class="body">{line}</p>
  </div>
  <Passphrase
    id="jp-unlock"
    label="Passphrase"
    bind:value
    bind:shown
    bind:input
    {error}
    readonly={journal.unlocking}
    autocomplete="current-password"
  />
  <button class="btn btn-primary" type="submit" aria-busy={journal.unlocking}>
    {#if journal.unlocking}
      <span>Unlocking…</span><Icon name="sync" class="spin" />
    {:else}
      <span>Unlock</span>
    {/if}
  </button>
  {#if forgot}
    <a
      class="btn-text jlink"
      href="/journal/forgot"
      onclick={(e) => router.click(e, '/journal/forgot')}
    >
      Forgot your passphrase?
    </a>
  {/if}
</form>
