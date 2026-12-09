<script lang="ts">
  import { tick } from 'svelte';
  import { JournalCryptoError, MIN_PASSPHRASE } from '../core/journal-crypto';
  import { failureOf, journal } from '../lib/journal.svelte';
  import { router } from '../lib/router.svelte';
  import { status } from '../lib/status.svelte';
  import { ui } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';
  import Passphrase from './Passphrase.svelte';

  /** Change passphrase (P2-JournalSettingsStates 01 to 04). */
  let current = $state('');
  let next = $state('');
  let again = $state('');
  let s1 = $state(false);
  let s2 = $state(false);
  let s3 = $state(false);
  let submitted = $state(false);
  let wrong = $state(false);
  let offline = $state(false);
  let failure = $state<'storage' | 'other' | null>(null);
  let busy = $state(false);
  let i1 = $state<HTMLInputElement>();
  let i2 = $state<HTMLInputElement>();
  let i3 = $state<HTMLInputElement>();

  const errors = $derived({
    current: wrong ? 'That isn’t the passphrase. Check it and try again.' : '',
    next:
      [...next].length < MIN_PASSPHRASE
        ? 'Use at least 8 characters. Four or more words is easiest to remember.'
        : '',
    again: again !== next ? 'The two don’t match. Type it again.' : '',
  });
  const running = $derived(busy || journal.progress !== null);
  const progress = $derived(journal.progress);

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (running) return;
    submitted = true;
    wrong = false;
    failure = null;
    offline = false;
    await tick();
    if (errors.next) return i2?.focus();
    if (errors.again) return i3?.focus();
    if (!status.online) {
      offline = true;
      return;
    }
    busy = true;
    try {
      await journal.changePassphrase(current, next);
      ui.showToast('Passphrase changed', 'Your other devices will ask for the new one');
      router.go('/settings/journal');
    } catch (err) {
      if (err instanceof JournalCryptoError && err.kind === 'wrong-passphrase') {
        wrong = true;
        await tick();
        i1?.focus();
      } else failure = failureOf(err);
    } finally {
      busy = false;
    }
  }
</script>

<form class="jform" onsubmit={submit} novalidate>
  <Passphrase
    id="jp-cur"
    label="Current passphrase"
    bind:value={current}
    bind:shown={s1}
    bind:input={i1}
    error={errors.current}
    readonly={running}
    autocomplete="current-password"
  />
  <Passphrase
    id="jp-next"
    label="New passphrase"
    bind:value={next}
    bind:shown={s2}
    bind:input={i2}
    error={submitted ? errors.next : ''}
    hint="At least 8 characters."
    readonly={running}
  />
  <Passphrase
    id="jp-next2"
    label="Type it again"
    bind:value={again}
    bind:shown={s3}
    bind:input={i3}
    error={submitted && !errors.next ? errors.again : ''}
    readonly={running}
  />
  <div class="jwarn">
    <Icon name="lock" size={18} />
    <span>
      <b>If you forget it, your journal is lost.</b> We can’t reset it. Your habits, goals and mood are
      not affected.
    </span>
  </div>
  {#if offline}
    <div class="banner" role="status">
      <Icon name="cloud-off" />
      <span>Changing the passphrase needs a connection.</span>
    </div>
  {/if}
  {#if failure === 'storage'}
    <div class="banner" role="alert">
      <Icon name="alert" />
      <span>
        The passphrase wasn’t changed: this device is out of storage. Free up some space, then tap
        Change passphrase again.
      </span>
    </div>
  {:else if failure === 'other'}
    <div class="banner" role="alert">
      <Icon name="alert" />
      <span>
        The passphrase couldn’t be changed on this device. Tap Change passphrase to try again.
      </span>
    </div>
  {/if}
  <button class="btn btn-primary" type="submit" aria-busy={running}>
    {#if running}
      <span>
        {progress && progress.total >= 50
          ? `Re-encrypting ${progress.done} of ${progress.total}…`
          : 'Changing…'}
      </span>
      <Icon name="sync" class="spin" />
    {:else}
      <span>Change passphrase</span>
    {/if}
  </button>
  {#if running}
    <p class="hint">Keep GritHouse open. Your entries stay readable while this runs.</p>
  {/if}
</form>
