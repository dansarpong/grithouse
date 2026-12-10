<script lang="ts">
  import { onDestroy } from 'svelte';
  import AlertBanner from '../components/AlertBanner.svelte';
  import FieldError from '../components/FieldError.svelte';
  import HelpButton from '../components/HelpButton.svelte';
  import Icon from '../components/Icon.svelte';
  import SourceBlock from '../components/SourceBlock.svelte';
  import { auth } from '../lib/auth.svelte';
  import { EMAIL_CODE } from '../lib/flags';
  import { LinkSender } from '../lib/link-sender.svelte';
  import { isPhone } from '../lib/device-label';
  import { OTHER_BROWSER } from '../lib/magic-link';
  import { signedOutText } from '../lib/sync-view';
  import { formatWait, isValidEmail } from '../lib/send-link';

  let { onsent }: { onsent: (email: string) => void } = $props();

  const sender = new LinkSender();
  onDestroy(() => sender.destroy());

  // A stored address (an email older than 15 minutes, or a link opened elsewhere) is filled in.
  const stored = auth.pendingEmail ?? auth.sessionEnded?.email ?? '';
  let email = $state(stored);
  const ended = $derived(
    auth.sessionEnded ? signedOutText(auth.sessionEnded.waiting, auth.sessionEnded.email) : null,
  );
  // `seen`: the field opened with something in it, or the note's address went in once; it is never
  // refilled after that. `filled` is the note's own address, which leaves with the note.
  let filled = auth.pendingEmail ? '' : stored;
  let seen = stored;
  $effect(() => {
    const note = auth.sessionEnded;
    if (email) seen ||= email;
    if (note && !email && !seen) email = seen = filled = note.email;
    else if (!note && filled) {
      if (email === filled) email = '';
      filled = '';
    }
  });
  let invalid = $state(false);
  let input: HTMLInputElement | undefined = $state();

  async function send() {
    if (!isValidEmail(email)) {
      invalid = true;
      input?.focus();
      return;
    }
    if (await sender.send(email.trim())) onsent(email.trim());
    else if (sender.invalid) input?.focus();
  }

  function submit(e: SubmitEvent) {
    e.preventDefault();
    void send();
  }

  function sendNew() {
    if (isValidEmail(email)) void send();
    else input?.focus();
  }

  function edited() {
    invalid = false;
    sender.clearBanner();
    if (auth.linkError) auth.linkError = null;
  }

  const showInvalid = $derived(invalid || sender.invalid);
  const banner = $derived(
    auth.linkError === OTHER_BROWSER
      ? 'other-browser'
      : auth.linkError && !sender.banner
        ? 'expired'
        : sender.banner,
  );
</script>

<main class="auth">
  <div class="topbar">
    <span class="wordmark">GritHouse</span>
    <HelpButton />
  </div>
  <div class="auth-cols">
    <div class="auth-intro">
      <h1 class="title1 signin-h1" tabindex="-1">Habits that move your goals.</h1>
      <p class="body">Sign in with your email. No password to remember.</p>
    </div>
    <form class="auth-form" novalidate onsubmit={submit}>
      {#if ended}
        <div class="banner plain" role="status">
          <Icon name={isPhone() ? 'phone' : 'laptop'} />
          <span>{ended.before}<b>{ended.email}</b>{ended.after}</span>
        </div>
      {/if}
      <div class="field">
        <label for="si-email">Email</label>
        <input
          id="si-email"
          type="email"
          name="email"
          autocomplete="email"
          placeholder="you@example.com"
          aria-invalid={showInvalid ? 'true' : undefined}
          aria-describedby={showInvalid ? 'si-email-err' : 'si-email-hint'}
          bind:value={email}
          bind:this={input}
          oninput={edited}
        />
        {#if showInvalid}
          <FieldError id="si-email-err" text="Enter a full email address, like name@example.com." />
        {:else}
          <span class="hint" id="si-email-hint">
            Pasting is fine. Only your email is stored, no name.
          </span>
        {/if}
      </div>
      {#if banner === 'offline'}
        <AlertBanner
          icon="cloud-off"
          text="You’re offline. Sign-in needs a connection: connect, then send again."
        />
      {:else if banner === 'rate'}
        <AlertBanner
          icon="mail"
          text="Too many links asked for. You can send another in a minute."
        />
      {:else if banner === 'failed'}
        <AlertBanner
          icon="alert"
          text="We couldn’t send the link. Try again in a moment."
          action="Try again"
          onaction={send}
        />
      {:else if banner === 'other-browser'}
        <AlertBanner
          icon="alert"
          text={EMAIL_CODE
            ? 'This link only works where you asked for it. Go back there and type the 6-digit code from the email.'
            : 'That link only works in the browser where you asked for it, and it’s now used up. Send a new link from here to sign in on this device.'}
        />
      {:else if banner === 'expired'}
        <AlertBanner
          icon="mail"
          text="That sign-in link has expired. Links last 15 minutes."
          action="Send new"
          onaction={sendNew}
        />
      {/if}
      {#if sender.waiting}
        <button class="btn btn-waiting" type="button" aria-disabled="true">
          <span>Send again in {formatWait(sender.waitLeft)}</span>
        </button>
      {:else}
        <button class="btn btn-primary" type="submit" aria-busy={sender.sending}>
          {#if sender.sending}
            <span>Sending link…</span><Icon name="sync" class="spin" />
          {:else}
            <span>Email me a sign-in link</span><Icon name="arrow-right" stroke={2.5} />
          {/if}
        </button>
      {/if}
      <span class="sr-only" role="status">{sender.waitEnded ? 'Email me a sign-in link' : ''}</span>
    </form>
  </div>
  <div class="privacy">
    <Icon name="shield" />
    <div style="display: flex; flex-direction: column; gap: 12px;">
      <span>
        No ads, no trackers. Your data is never sold. Everything you log is saved on this device
        first and works offline.
      </span>
      <SourceBlock />
    </div>
  </div>
</main>
