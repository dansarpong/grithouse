<script lang="ts">
  import { tick } from 'svelte';
  import { failureOf, journal } from '../lib/journal.svelte';
  import { entriesWord } from '../lib/journal-text';
  import { router } from '../lib/router.svelte';
  import { ui } from '../lib/ui.svelte';
  import FieldError from './FieldError.svelte';
  import Icon from './Icon.svelte';

  /** Start again (Forgot your passphrase?) and Turn off journal: both delete every entry (P2-JournalUnlockStates 09 and 10, P2-JournalSettingsStates 05). */
  let { mode, onset }: { mode: 'again' | 'off'; onset?: () => void } = $props();

  let typed = $state('');
  let error = $state(false);
  let busy = $state(false);
  let failure = $state<'storage' | 'other' | null>(null);
  let input = $state<HTMLInputElement>();

  const n = $derived(journal.count);
  const back = $derived(mode === 'again' ? '/journal' : '/settings/journal');
  const none = $derived(mode === 'off' && n === 0);
  /** Start again with no entries: nothing to delete, so no confirmation field (#130). */
  const empty = $derived(mode === 'again' && n === 0);
  const action = $derived(none ? 'Turn off journal' : `Delete ${entriesWord(n)}`);

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (busy) return;
    if (empty) return onset?.();
    failure = null;
    if (typed.trim().toLowerCase() !== 'delete') {
      error = true;
      await tick();
      input?.focus();
      return;
    }
    error = false;
    busy = true;
    try {
      await journal.erase();
      if (mode === 'off') ui.showToast('Journal is off', 'Its entries are deleted');
      router.go('/journal');
    } catch (err) {
      failure = failureOf(err);
    } finally {
      busy = false;
    }
  }
</script>

<form class="jform" onsubmit={submit} novalidate>
  <div class="jlead">
    <h2 class="title2">
      {mode === 'again' ? 'Start the journal again?' : 'Turn off the journal?'}
    </h2>
    {#if empty}
      <p class="body">
        Nobody can open your journal without the passphrase, including us. You have no entries, so
        nothing is lost: set a new passphrase.
      </p>
    {:else if mode === 'again'}
      <p class="body">
        Nobody can open your journal without the passphrase, including us. Starting again deletes
        all {entriesWord(n)} on every device, then asks for a new passphrase.
      </p>
      <p class="body small">Your habits, goals, tasks and mood stay as they are.</p>
    {:else if none}
      <p class="body">This deletes the passphrase.</p>
    {:else}
      <p class="body">
        This deletes all {entriesWord(n)} on every device, and the passphrase with them. They can’t be
        brought back.
      </p>
      <p class="body small">Export your data first if you want a copy you can read.</p>
    {/if}
  </div>
  {#if !empty}
    <div class="field">
      <label for="je-confirm">Type “delete” to confirm</label>
      <input
        id="je-confirm"
        bind:this={input}
        bind:value={typed}
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        readonly={busy}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? 'je-confirm-err' : undefined}
      />
      {#if error}<FieldError id="je-confirm-err" text="Type delete to confirm." />{/if}
    </div>
  {/if}
  {#if failure}
    <div class="banner" role="alert">
      <Icon name="alert" />
      <span>
        {failure === 'storage'
          ? 'Your journal wasn’t deleted: this device is out of storage. Free up some space, then tap Delete again.'
          : 'Your journal couldn’t be deleted on this device. Tap Delete to try again.'}
      </span>
    </div>
  {/if}
  <button class="btn btn-primary" type="submit" aria-busy={busy}>
    {#if busy}
      <span>Deleting…</span><Icon name="sync" class="spin" />
    {:else}
      <span>{empty ? 'Set a new passphrase' : action}</span>
    {/if}
  </button>
  <a class="btn btn-secondary" href={back} onclick={(e) => router.click(e, back)}>
    <span>Cancel</span>
  </a>
</form>
