<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { auth } from './lib/auth.svelte';
  import { router } from './lib/router.svelte';
  import { status } from './lib/status.svelte';
  import { createDb, dbNameFor, type GritDb } from './db';
  import HelpSheet from './components/HelpSheet.svelte';
  import SyncSheet from './components/SyncSheet.svelte';
  import { ui } from './lib/ui.svelte';
  import type { HelpScreen } from './lib/help';
  import { OTHER_BROWSER } from './lib/magic-link';
  import { isPendingFresh, readPendingSentAt } from './lib/pending-email';
  import { pageTitle, routeName, type ScreenName } from './lib/titles';
  import CheckEmail from './routes/CheckEmail.svelte';
  import Goals from './routes/Goals.svelte';
  import Results from './routes/Results.svelte';
  import Settings from './routes/Settings.svelte';
  import SignIn from './routes/SignIn.svelte';
  import Today from './routes/Today.svelte';

  let sentTo = $state<string | null>(null);
  const checkEmailFor = $derived(sentTo);

  // A failed link lands back here: if we know where it was sent, reopen Check your email with the
  // banner. Latched in sentTo so typing, Send it again or the banner's Send new never drops it.
  $effect(() => {
    if (
      auth.linkError &&
      auth.linkError !== OTHER_BROWSER &&
      auth.pendingEmail &&
      untrack(() => !sentTo)
    )
      sentTo = auth.pendingEmail;
  });

  // Reloading or relaunching on Check your email reopens it from the stored address while the
  // link is under 15 minutes old.
  let reopenChecked = false;
  $effect(() => {
    if (auth.status !== 'signed-out' || reopenChecked) return;
    reopenChecked = true;
    if (
      auth.pendingEmail &&
      auth.linkError !== OTHER_BROWSER &&
      untrack(() => !sentTo) &&
      isPendingFresh(readPendingSentAt())
    )
      sentTo = auth.pendingEmail;
  });

  // Move focus to the new screen's h1 when the screen changes (not on first load).
  const screen = $derived(
    auth.status === 'signed-in'
      ? router.route
      : auth.status === 'signed-out'
        ? checkEmailFor
          ? 'check-email'
          : 'sign-in'
        : 'loading',
  );
  let firstScreen = true;
  $effect(() => {
    if (screen === 'loading') return;
    if (firstScreen) {
      firstScreen = false;
      return;
    }
    void tick().then(() => document.querySelector<HTMLElement>('h1')?.focus());
  });

  // The screen name is the page title's and the help title's.
  const name = $derived.by((): ScreenName => {
    if (auth.status === 'signed-in') return routeName(router.route);
    return checkEmailFor ? 'Check your email' : 'Sign in';
  });
  $effect(() => {
    if (screen !== 'loading') document.title = pageTitle(name);
  });

  const help = $derived.by((): { screen: HelpScreen; title: string } => {
    const title = name;
    if (auth.status !== 'signed-in') return { screen: 'signin', title };
    return { screen: router.route === '/settings' ? 'settings' : 'other', title };
  });

  onMount(() => {
    void auth.init();
  });

  $effect(() => {
    void router.route;
    void auth.status;
    ui.panel = null;
  });

  // Local data opens as soon as we know whose it is, signed in on the network or not.
  let db: GritDb | null = null;
  const userId = $derived(auth.identity?.id);
  $effect(() => {
    const id = userId;
    if (!id) return;
    db = createDb(dbNameFor(id));
    const stop = status.start(db);
    return () => {
      stop();
      db?.close();
      db = null;
    };
  });
</script>

{#if auth.status === 'signed-in'}
  {#if router.route === '/goals'}
    <Goals />
  {:else if router.route === '/results'}
    <Results />
  {:else if router.route === '/settings'}
    <Settings />
  {:else}
    <Today />
  {/if}
{:else if auth.status === 'signed-out'}
  {#if checkEmailFor}
    <CheckEmail
      email={checkEmailFor}
      onback={() => {
        auth.forgetPendingEmail();
        sentTo = null;
        auth.linkError = null;
      }}
    />
  {:else}
    <SignIn onsent={(email) => (sentTo = email)} />
  {/if}
{/if}

{#if ui.panel === 'help'}
  <HelpSheet screen={help.screen} title={help.title} />
{:else if ui.panel === 'sync'}
  <SyncSheet />
{/if}
