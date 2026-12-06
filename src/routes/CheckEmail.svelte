<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import AlertBanner from '../components/AlertBanner.svelte';
  import FieldError from '../components/FieldError.svelte';
  import HelpButton from '../components/HelpButton.svelte';
  import Icon from '../components/Icon.svelte';
  import { auth } from '../lib/auth.svelte';
  import { CodeEntry } from '../lib/code-entry.svelte';
  import { EMAIL_CODE } from '../lib/flags';
  import { LinkSender } from '../lib/link-sender.svelte';
  import { formatWait } from '../lib/send-link';
  import { secondsUntilNextSend } from '../lib/send-rate';

  let { email, onback }: { email: string; onback: () => void } = $props();

  const sender = new LinkSender();
  const entry = new CodeEntry();
  onDestroy(() => {
    sender.destroy();
    entry.destroy();
  });

  let input: HTMLInputElement | undefined = $state();

  // Link-only: Send it again waits out the one-email-a-minute limit, from the first send on.
  onMount(() => {
    if (!EMAIL_CODE) sender.hold(secondsUntilNextSend(email));
  });

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (EMAIL_CODE && (await entry.submit(email)) === 'field-error') input?.focus();
  }

  function edited(e: Event) {
    const field = e.currentTarget as HTMLInputElement;
    entry.set(field.value);
    field.value = entry.code;
    sender.clearBanner();
    if (auth.linkError) auth.linkError = null;
  }

  async function again() {
    if (await sender.send(email)) {
      auth.linkError = null;
      entry.clearBanner();
      if (!EMAIL_CODE) {
        sender.sentAgain = true;
        sender.hold(secondsUntilNextSend(email));
      }
    }
  }

  const banner = $derived(
    !EMAIL_CODE && sender.banner === 'rate'
      ? null
      : entry.banner
        ? `code-${entry.banner}`
        : auth.linkError && !sender.banner
          ? 'expired'
          : sender.banner,
  );
  const invalid = $derived(entry.error !== null);
</script>

<main class="auth">
  <div class="topbar">
    <div class="topbar-left phone-only">
      <button
        class="help"
        type="button"
        aria-label="Back"
        style="margin: 0 0 0 -12px;"
        onclick={onback}
      >
        <Icon name="back" size={24} />
      </button>
      <span class="label">Sign in</span>
    </div>
    <span class="wordmark laptop-only">GritHouse</span>
    <div class="topbar-right"><HelpButton /></div>
  </div>
  <div class="auth-cols">
    <div class="auth-intro tight">
      <a
        class="back-link laptop-only"
        href="/"
        onclick={(e) => {
          e.preventDefault();
          onback();
        }}
      >
        <Icon name="back" size={20} />Sign in
      </a>
      <Icon name="mail" size={40} class="mail-icon" />
      <h1 class="title1" tabindex="-1">Check your email</h1>
      {#if EMAIL_CODE}
        <p class="body">
          We sent a sign-in link and a 6-digit code to <b>{email}</b>. Tap the link on this device,
          or type the code here.
        </p>
      {:else}
        <p class="body">
          We sent a sign-in link to <b>{email}</b>. Open the email on this device and tap the link.
        </p>
      {/if}
    </div>
    <div class="auth-side">
      {#if EMAIL_CODE}
        <form class="auth-form" novalidate onsubmit={submit}>
          {#if EMAIL_CODE}
            <div class="field">
              <label for="ce-code">6-digit code</label>
              <input
                id="ce-code"
                class="code num"
                type="text"
                inputmode="numeric"
                autocomplete="one-time-code"
                placeholder="······"
                aria-invalid={invalid ? 'true' : undefined}
                aria-describedby={invalid ? 'ce-code-err' : 'ce-code-hint'}
                value={entry.code}
                bind:this={input}
                oninput={edited}
              />
              {#if entry.error === 'short'}
                <FieldError id="ce-code-err" text="Enter all 6 digits from the email." />
              {:else if entry.error === 'wrong'}
                <FieldError
                  id="ce-code-err"
                  text="That code doesn’t match. Use the code from the newest email."
                />
              {:else}
                <span class="hint" id="ce-code-hint">
                  From the same email. Use it if the link opened somewhere else.
                </span>
              {/if}
            </div>
          {/if}
          {#if banner === 'code-offline'}
            <AlertBanner
              icon="cloud-off"
              text="You’re offline. Signing in needs a connection: connect, then try again."
            />
          {:else if banner === 'code-rate'}
            <AlertBanner
              icon="alert"
              text="Too many wrong codes. You can try again in a few minutes."
            />
          {:else if banner === 'code-expired'}
            <AlertBanner
              icon="mail"
              text="That code has expired. Codes last 15 minutes."
              action={sender.waiting ? undefined : 'Send new'}
              onaction={again}
            />
          {:else if banner === 'offline'}
            <AlertBanner
              icon="cloud-off"
              text={EMAIL_CODE
                ? 'You’re offline. Sign-in needs a connection: connect, then send again.'
                : 'You’re offline. Sending a new link needs a connection: connect, then try again.'}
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
              onaction={again}
            />
          {:else if banner === 'expired'}
            <AlertBanner
              icon="mail"
              text="That sign-in link has expired. Links last 15 minutes."
              action={sender.waiting ? undefined : 'Send new'}
              onaction={again}
            />
          {/if}
          {#if EMAIL_CODE}
            {#if entry.waiting}
              <button class="btn btn-waiting" type="button" aria-disabled="true">
                <span>Try again in {formatWait(entry.waitLeft)}</span>
              </button>
            {:else}
              <button class="btn btn-primary" type="submit" aria-busy={entry.busy}>
                {#if entry.busy}
                  <span>Signing in…</span><Icon name="sync" class="spin" />
                {:else}
                  <span>Sign in</span><Icon name="arrow-right" stroke={2.5} />
                {/if}
              </button>
            {/if}
          {/if}
        </form>
      {:else}
        <div class="auth-form">
          <div class="note">
            <Icon name="alert" />
            <span>
              The link only works in this browser, where you asked for it. Opened anywhere else,
              it’s used up and you’ll need a new one.
            </span>
          </div>
          {#if banner === 'code-offline'}
            <AlertBanner
              icon="cloud-off"
              text="You’re offline. Signing in needs a connection: connect, then try again."
            />
          {:else if banner === 'code-rate'}
            <AlertBanner
              icon="alert"
              text="Too many wrong codes. You can try again in a few minutes."
            />
          {:else if banner === 'code-expired'}
            <AlertBanner
              icon="mail"
              text="That code has expired. Codes last 15 minutes."
              action={sender.waiting ? undefined : 'Send new'}
              onaction={again}
            />
          {:else if banner === 'offline'}
            <AlertBanner
              icon="cloud-off"
              text={EMAIL_CODE
                ? 'You’re offline. Sign-in needs a connection: connect, then send again.'
                : 'You’re offline. Sending a new link needs a connection: connect, then try again.'}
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
              onaction={again}
            />
          {:else if banner === 'expired'}
            <AlertBanner
              icon="mail"
              text="That sign-in link has expired. Links last 15 minutes."
              action={sender.waiting ? undefined : 'Send new'}
              onaction={again}
            />
          {/if}

          <p class="sent-line" role="status">
            {#if sender.sentAgain}<Icon name="mail" />New link sent. Only the newest link works.{/if}
          </p>
        </div>
      {/if}
      <div class="link-row">
        {#if !EMAIL_CODE && sender.waiting}
          <button class="btn-text wait-text" type="button" aria-disabled="true">
            Send again in {formatWait(sender.waitLeft)}
          </button>
        {:else}
          <button class="btn-text" type="button" aria-busy={sender.sending} onclick={again}>
            {sender.sending ? 'Sending link…' : 'Send it again'}
          </button>
        {/if}
        <button
          class="btn-text"
          type="button"
          onclick={() => {
            auth.forgetPendingEmail();
            onback();
          }}
        >
          Use a different email
        </button>
      </div>
    </div>
  </div>
  <div class="auth-foot">
    <span class="tip">
      {EMAIL_CODE
        ? 'The link and the code last 15 minutes and work once.'
        : 'The link lasts 15 minutes and works once.'}
    </span>
  </div>
</main>
