<script lang="ts">
  import { tick } from 'svelte';
  import { MIN_PASSPHRASE } from '../core/journal-crypto';
  import { failureOf, journal } from '../lib/journal.svelte';
  import { habits } from '../lib/habits.svelte';
  import { status } from '../lib/status.svelte';
  import { ui } from '../lib/ui.svelte';
  import FieldError from './FieldError.svelte';
  import Icon from './Icon.svelte';
  import JournalLockLine from './JournalLockLine.svelte';
  import Passphrase from './Passphrase.svelte';

  /** Set a passphrase (P2-JournalLock, P2-JournalLockStates). One form, checked on Turn on journal. */
  let { replace = false }: { replace?: boolean } = $props();
  let value = $state('');
  let again = $state('');
  let ack = $state(false);
  let shown = $state(false);
  let shown2 = $state(false);
  let submitted = $state(false);
  let busy = $state(false);
  let offline = $state(false);
  let failure = $state<'storage' | 'other' | null>(null);
  let first = $state<HTMLInputElement>();
  let second = $state<HTMLInputElement>();
  let box = $state<HTMLInputElement>();

  const short = $derived([...value].length < MIN_PASSPHRASE);
  const errors = $derived({
    first: short ? 'Use at least 8 characters. Four or more words is easiest to remember.' : '',
    second: !short && again !== value ? 'The two don’t match. Type it again.' : '',
    ack: ack ? '' : 'Tick this to turn on the journal.',
  });
  const show = $derived({
    first: submitted ? errors.first : '',
    second: submitted ? errors.second : '',
    ack: submitted ? errors.ack : '',
  });

  $effect(() => {
    ui.nameOverride = 'Set a passphrase';
    return () => (ui.nameOverride = null);
  });

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (busy) return;
    submitted = true;
    failure = null;
    offline = false;
    await tick();
    if (errors.first) return first?.focus();
    if (errors.second) return second?.focus();
    if (errors.ack) return box?.focus();
    if (!status.online || !habits.synced) {
      offline = true;
      return;
    }
    busy = true;
    try {
      await journal.turnOn(value, replace);
      value = again = '';
      shown = shown2 = false;
      ui.showToast('Journal is on', 'Only you can read it');
      await tick();
      document.querySelector<HTMLElement>('h1')?.focus();
    } catch (err) {
      failure = failureOf(err);
    } finally {
      busy = false;
    }
  }
</script>

<form class="jform" onsubmit={submit} novalidate>
  <JournalLockLine />
  <Passphrase
    id="jp-new"
    label="Passphrase"
    bind:value
    bind:shown
    bind:input={first}
    error={show.first}
    readonly={busy}
  />
  <Passphrase
    id="jp-again"
    label="Type it again"
    bind:value={again}
    bind:shown={shown2}
    bind:input={second}
    error={show.second}
    readonly={busy}
  />
  <div class="jwarn">
    <Icon name="lock" size={18} />
    <span>
      <b>If you forget it, your journal is lost.</b> We can’t reset it. Your habits, goals and mood are
      not affected.
    </span>
  </div>
  <div class="jack">
    <label class="jack-label">
      <input
        type="checkbox"
        bind:checked={ack}
        bind:this={box}
        aria-invalid={show.ack ? 'true' : undefined}
        aria-describedby={show.ack ? 'jp-ack-err' : undefined}
      />
      <span>I understand a lost passphrase means a lost journal</span>
    </label>
    {#if show.ack}<FieldError id="jp-ack-err" text={show.ack} />{/if}
  </div>
  {#if offline}
    <div class="banner" role="status">
      <Icon name="cloud-off" />
      <span>
        Turning on the journal needs a connection once, to check it isn’t already on for your
        account. Your passphrase isn’t sent.
      </span>
    </div>
  {/if}
  {#if failure}
    <div class="banner" role="alert">
      <Icon name="alert" />
      <span>
        {failure === 'storage'
          ? 'The journal wasn’t turned on: this device is out of storage. Free up some space, then tap Turn on journal again.'
          : 'The journal couldn’t be turned on on this device. Tap Turn on journal to try again.'}
      </span>
    </div>
  {/if}
  <button class="btn btn-primary" type="submit" aria-busy={busy}>
    {#if busy}
      <span>Turning on…</span><Icon name="sync" class="spin" />
    {:else}
      <span>Turn on journal</span>
    {/if}
  </button>
</form>
