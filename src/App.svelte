<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { auth } from './lib/auth.svelte';
  import { router } from './lib/router.svelte';
  import { status } from './lib/status.svelte';
  import { createDb, dbNameFor, loadRecordContext, type GritDb } from './db';
  import { SyncEngine } from './sync/engine';
  import { supabaseRemote } from './sync/remote';
  import { supabase } from './lib/supabase';
  import DataError from './components/DataError.svelte';
  import HelpSheet from './components/HelpSheet.svelte';
  import SyncSheet from './components/SyncSheet.svelte';
  import { ui } from './lib/ui.svelte';
  import { habits } from './lib/habits.svelte';
  import { shortDate, fromLocalDate } from './lib/dates';
  import type { HelpScreen } from './lib/help';
  import { OTHER_BROWSER } from './lib/magic-link';
  import { isPendingFresh, readPendingSentAt } from './lib/pending-email';
  import { pageTitle, routeName, type ScreenName } from './lib/titles';
  import CheckEmail from './routes/CheckEmail.svelte';
  import Goals from './routes/Goals.svelte';
  import HabitEditor from './routes/HabitEditor.svelte';
  import Deleted from './routes/Deleted.svelte';
  import Habits from './routes/Habits.svelte';
  import Results from './routes/Results.svelte';
  import Settings from './routes/Settings.svelte';
  import SignIn from './routes/SignIn.svelte';
  import Today from './routes/Today.svelte';

  let sentTo = $state<string | null>(null);
  // The on-device database couldn't be opened: a full-screen state replaces the app.
  let dataError = $state(false);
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
    void tick().then(() => {
      // The phone and laptop layouts each carry an h1; the hidden one can't take focus.
      const visible = [...document.querySelectorAll<HTMLElement>('h1')].find(
        (h) => h.getClientRects().length > 0,
      );
      visible?.focus();
    });
  });

  // The screen name is the page title's and the help title's.
  const pastDay = $derived(
    auth.status === 'signed-in' &&
      router.route === '/' &&
      habits.ready &&
      habits.selected !== habits.today,
  );
  const name = $derived.by((): ScreenName => {
    if (pastDay) return shortDate(fromLocalDate(habits.selected));
    if (auth.status === 'signed-in') return routeName(router.route);
    return checkEmailFor ? 'Check your email' : 'Sign in';
  });
  $effect(() => {
    if (screen !== 'loading') document.title = pageTitle(name);
  });

  const help = $derived.by((): { screen: HelpScreen; title: string } => {
    const title = name;
    if (auth.status !== 'signed-in') return { screen: 'signin', title };
    const route = router.route;
    if (route === '/settings') return { screen: 'settings', title };
    if (route === '/habits') return { screen: 'habits', title };
    if (route === '/habits/new' || router.habitId) return { screen: 'habit-editor', title };
    if (route !== '/') return { screen: 'other', title };
    if (pastDay) return { screen: 'past-day', title };
    const noHabits = habits.ready && !habits.habits.some((h) => !h.archived);
    return { screen: noHabits ? 'today-empty' : 'today', title };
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
  const userId = $derived(auth.identity?.id);
  $effect(() => {
    const id = userId;
    if (!id) return;
    dataError = false;
    const db: GritDb = createDb(dbNameFor(id));
    let stopStatus = status.start(db, null);
    let engine: SyncEngine | null = null;
    let stopHabits = () => {};
    let closed = false;
    // Sync starts as soon as the account's data is open, whether or not the network is up: it
    // waits for a connection by itself.
    void loadRecordContext(db, id)
      .then((ctx) => {
        if (closed) return;
        engine = new SyncEngine({
          db,
          ctx,
          remote: supabaseRemote(supabase),
          build: typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : undefined,
        });
        stopStatus();
        stopStatus = status.start(db, engine);
        engine.start();
      })
      .catch(() => {
        /* the local database can't open: the data error state covers it */
      });
    void habits
      .open(db, id)
      .then((s) => {
        if (closed) s();
        else stopHabits = s;
      })
      .catch(() => {
        if (!closed) dataError = true;
      });
    return () => {
      closed = true;
      stopHabits();
      habits.close();
      // Sign-out or another account: nothing more is sent under this identity, and the screen
      // state of this account is dropped.
      void engine?.stop();
      stopStatus();
      db.close();
    };
  });
</script>

{#if auth.status === 'signed-in' && dataError}
  <DataError />
{:else if auth.status === 'signed-in'}
  {#if router.route === '/goals'}
    <Goals />
  {:else if router.route === '/results'}
    <Results />
  {:else if router.route === '/settings'}
    <Settings />
  {:else if router.route === '/settings/deleted'}
    {#if habits.ready}<Deleted />{/if}
  {:else if router.route === '/habits'}
    {#if habits.ready}<Habits />{/if}
  {:else if router.route === '/habits/new' || router.habitId}
    {#if habits.ready}
      {#key router.route}<HabitEditor />{/key}
    {/if}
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
