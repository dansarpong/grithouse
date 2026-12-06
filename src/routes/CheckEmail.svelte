<script lang="ts">
  import { onDestroy } from 'svelte';
  import AlertBanner from '../components/AlertBanner.svelte';
  import FieldError from '../components/FieldError.svelte';
  import HelpButton from '../components/HelpButton.svelte';
  import Icon from '../components/Icon.svelte';
  import { auth } from '../lib/auth.svelte';
  import { LinkSender } from '../lib/link-sender.svelte';
  import { checkPastedLink } from '../lib/magic-link';
  import { supabaseUrl } from '../lib/supabase';

  let { email, onback }: { email: string; onback: () => void } = $props();

  const sender = new LinkSender();
  onDestroy(() => sender.destroy());

  let pasted = $state('');
  let invalid = $state(false);
  let input: HTMLInputElement | undefined = $state();

  function follow(e: SubmitEvent) {
    e.preventDefault();
    const origins = [location.origin];
    try {
      origins.push(new URL(supabaseUrl).origin);
    } catch {
      /* no Supabase URL configured */
    }
    const result = checkPastedLink(pasted, origins);
    if (result.kind === 'follow') {
      location.assign(result.url);
    } else {
      invalid = true;
      input?.focus();
    }
  }

  function edited() {
    invalid = false;
    sender.clearBanner();
    if (auth.linkError) auth.linkError = null;
  }

  async function again() {
    if (await sender.send(email)) auth.linkError = null;
  }

  const banner = $derived(auth.linkError && !sender.banner ? 'expired' : sender.banner);
</script>

<main class="auth">
  <div class="topbar">
    <div class="topbar-left">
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
    <div class="topbar-right"><HelpButton /></div>
  </div>
  <div class="auth-intro tight">
    <Icon name="mail" size={40} />
    <h1 class="title1" tabindex="-1">Check your email</h1>
    <p class="body">
      We sent a sign-in link to <b>{email}</b>. Open it on this device and you’re in.
    </p>
  </div>
  <form class="auth-form" style="padding-top: 12px; gap: 12px;" novalidate onsubmit={follow}>
    <div class="field">
      <label for="ce-link">Or paste the link here</label>
      <input
        id="ce-link"
        type="text"
        placeholder="https://…"
        aria-invalid={invalid ? 'true' : undefined}
        aria-describedby={invalid ? 'ce-link-err' : 'ce-link-hint'}
        bind:value={pasted}
        bind:this={input}
        oninput={edited}
      />
      {#if invalid}
        <FieldError
          id="ce-link-err"
          text="That isn’t a GritHouse sign-in link. Copy the whole link from the email."
        />
      {:else}
        <span class="hint" id="ce-link-hint">Handy if the email opened on another device.</span>
      {/if}
    </div>
    {#if banner === 'offline'}
      <AlertBanner
        icon="cloud-off"
        text="You’re offline. Sign-in needs a connection: connect, then send again."
      />
    {:else if banner === 'rate'}
      <AlertBanner icon="mail" text="Too many links asked for. You can send another in a minute." />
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
        action="Send new"
        onaction={again}
      />
    {/if}
    <button class="btn btn-primary" type="submit">
      <span>Sign in</span><Icon name="arrow-right" stroke={2.5} />
    </button>
  </form>
  <div class="link-row">
    <button class="btn-text" type="button" aria-busy={sender.sending} onclick={again}>
      {sender.sending ? 'Sending link…' : 'Send it again'}
    </button>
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
  <div style="margin-top: auto;">
    <span class="tip">The link expires after 15 minutes. Nothing else to remember.</span>
  </div>
</main>
