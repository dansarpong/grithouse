<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { auth } from './lib/auth.svelte';
  import { focusNewScreen } from './lib/focus';
  import { preloadNow, preloadScreens } from './lib/preload';
  import CaptureSheet from './components/CaptureSheet.svelte';
  import Lazy from './components/Lazy.svelte';
  import { router } from './lib/router.svelte';
  import { status } from './lib/status.svelte';
  import { createDb, dbNameFor, loadRecordContext, type GritDb } from './db';
  import { SyncEngine } from './sync/engine';
  import { supabaseRemote } from './sync/remote';
  import { supabase } from './lib/supabase';
  import SyncSheet from './components/SyncSheet.svelte';
  import LoadFailed from './components/LoadFailed.svelte';
  import DataError from './components/DataError.svelte';
  import { ui } from './lib/ui.svelte';
  import { habits } from './lib/habits.svelte';
  import { shortDate, fromLocalDate } from './lib/dates';
  import type { HelpScreen } from './lib/help';
  import { OTHER_BROWSER } from './lib/magic-link';
  import { isPendingFresh, readPendingSentAt } from './lib/pending-email';
  import { pageTitle, routeName, type ScreenName } from './lib/titles';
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
    void tick().then(focusNewScreen);
  });

  // The screen name is the page title's and the help title's.
  const pastDay = $derived(
    auth.status === 'signed-in' &&
      router.route === '/' &&
      habits.ready &&
      habits.selected !== habits.today,
  );
  const name = $derived.by((): ScreenName => {
    if (ui.welcome && auth.status === 'signed-in' && router.route === '/') return 'Welcome back';
    if (pastDay) return shortDate(fromLocalDate(habits.selected));
    if (auth.status === 'signed-in') {
      if (ui.nameOverride) return ui.nameOverride;
      const goal = router.goalId && !router.goalEditing ? habits.goal(router.goalId) : undefined;
      if (router.goalId && !router.goalEditing && habits.ready && !goal) return 'Goal not found';
      return goal ? goal.name : routeName(router.route);
    }
    return checkEmailFor ? 'Check your email' : 'Sign in';
  });
  $effect(() => {
    if (screen !== 'loading') document.title = pageTitle(ui.loadFailed ? 'Couldn’t load' : name);
  });

  const linkTitle = $derived.by(() => {
    const goal = ui.linkGoal ? habits.goal(ui.linkGoal) : undefined;
    const habit = ui.linkHabit ? habits.habit(ui.linkHabit) : undefined;
    return goal ? `Link habits to “${goal.name}”` : habit ? `Link “${habit.name}”` : 'Link';
  });

  const help = $derived.by((): { screen: HelpScreen; title: string } => {
    const title = name;
    if (auth.status !== 'signed-in') return { screen: 'signin', title };
    const route = router.route;
    if (route === '/settings') return { screen: 'settings', title };
    if (route === '/habits') return { screen: 'habits', title };
    if (route === '/results') return { screen: 'results', title };
    if (route === '/tasks') return { screen: 'tasks', title };
    if (router.taskId) return { screen: ui.laptop ? 'tasks' : 'task', title };
    if (route.startsWith('/projects/')) return { screen: 'project', title };
    if (route === '/habits/new' || router.habitId) return { screen: 'habit-editor', title };
    if (route === '/goals/new' || router.goalEditing) return { screen: 'goal-editor', title };
    if (route.startsWith('/goals')) {
      const none = habits.ready && habits.goals.length === 0;
      return { screen: router.goalId ? 'goal-detail' : none ? 'goals-empty' : 'goals', title };
    }
    if (route !== '/') return { screen: 'other', title };
    if (pastDay) return { screen: 'past-day', title };
    const noHabits = habits.ready && !habits.habits.some((h) => !h.archived);
    return { screen: noHabits ? 'today-empty' : 'today', title };
  });

  onMount(() => {
    void auth.init();
  });

  // Celebrations off: the tick, the goal bar and the level-up fade run instantly.
  $effect(() => {
    document.documentElement.toggleAttribute('data-calm', !habits.settings.celebrations);
  });

  $effect(() => {
    if (auth.status === 'signed-in' && habits.ready) preloadScreens();
  });
  let routeSeen = false;
  $effect(() => {
    void router.route;
    if (!routeSeen) routeSeen = true;
    else preloadNow();
  });

  $effect(() => {
    void router.route;
    void auth.status;
    ui.panel = null;
    ui.capture = false;
    // A Level-up left open by another screen takes its toast with it; one closed on the way here
    // (Change game settings) leaves the toast for Today.
    untrack(() => ui.leaveScreen());
    ui.loadFailed = null;
    ui.edited = false;
  });

  // Local data opens as soon as we know whose it is, signed in on the network or not.
  const userId = $derived(auth.identity?.id);
  $effect(() => {
    const id = userId;
    if (!id) return;
    return untrack(() => openAccount(id));
  });

  function openAccount(id: string): () => void {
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
  }
</script>

{#if ui.loadFailed}
  <LoadFailed />
{:else}
  {#if auth.status === 'signed-in' && dataError}
    <DataError />
  {:else if auth.status === 'signed-in'}
    {#if router.route === '/goals/new' || router.goalEditing}
      {#if habits.ready}
        {#key router.route}
          <Lazy load={() => import('./routes/GoalEditor.svelte')} />
        {/key}
      {/if}
    {:else if router.route.startsWith('/goals')}
      <Lazy load={() => import('./routes/Goals.svelte')} />
    {:else if router.route === '/tasks' || (router.taskId && ui.laptop)}
      {#if habits.ready}<Lazy load={() => import('./routes/Tasks.svelte')} />{/if}
    {:else if router.taskId}
      {#if habits.ready}<Lazy load={() => import('./routes/TaskScreen.svelte')} />{/if}
    {:else if router.route === '/projects/new' || router.projectEditing}
      {#if habits.ready}
        {#key router.route}<Lazy load={() => import('./routes/ProjectEditor.svelte')} />{/key}
      {/if}
    {:else if router.projectId}
      {#if habits.ready}<Lazy load={() => import('./routes/Project.svelte')} />{/if}
    {:else if router.route === '/results'}
      <Lazy load={() => import('./routes/Results.svelte')} />
    {:else if router.route === '/settings'}
      <Lazy load={() => import('./routes/Settings.svelte')} />
    {:else if router.route === '/settings/deleted'}
      {#if habits.ready}<Lazy load={() => import('./routes/Deleted.svelte')} />{/if}
    {:else if router.route === '/habits'}
      {#if habits.ready}<Lazy load={() => import('./routes/Habits.svelte')} />{/if}
    {:else if router.route === '/habits/new' || router.habitId}
      {#if habits.ready}
        {#key router.route}<Lazy load={() => import('./routes/HabitEditor.svelte')} />{/key}
      {/if}
    {:else}
      <Today />
    {/if}
  {:else if auth.status === 'signed-out'}
    {#if checkEmailFor}
      <Lazy
        load={() => import('./routes/CheckEmail.svelte')}
        email={checkEmailFor}
        onback={() => {
          auth.forgetPendingEmail();
          sentTo = null;
          auth.linkError = null;
        }}
      />
    {:else}
      <Lazy
        load={() => import('./routes/SignIn.svelte')}
        onsent={(email: string) => (sentTo = email)}
      />
    {/if}
  {/if}

  {#if ui.panel === 'help'}
    <Lazy
      sheet={{ title: `Help · ${help.title}`, closeLabel: ui.laptop ? 'Close help' : 'Close' }}
      load={() => import('./components/HelpSheet.svelte')}
      screen={help.screen}
      title={help.title}
    />
  {:else if ui.panel === 'sync'}
    <SyncSheet />
  {:else if ui.panel === 'energy'}
    <Lazy
      sheet={{ title: 'Mood saved', modal: true }}
      load={() => import('./components/EnergySheet.svelte')}
    />
  {:else if ui.panel === 'confirm'}
    <Lazy
      sheet={{ title: ui.confirm?.title ?? '', modal: true }}
      load={() => import('./components/ConfirmSheet.svelte')}
    />
  {:else if ui.panel === 'picker'}
    <Lazy
      sheet={{ title: ui.picker?.title ?? '', modal: true }}
      load={() => import('./components/PickerSheet.svelte')}
    />
  {:else if ui.panel === 'link'}
    <Lazy
      sheet={{ title: linkTitle, modal: true }}
      load={() => import('./components/LinkSheet.svelte')}
    />
  {/if}
{/if}

{#if ui.capture && auth.status === 'signed-in'}
  <CaptureSheet />
{/if}

{#if ui.levelUp && auth.status === 'signed-in'}
  <Lazy load={() => import('./components/LevelUp.svelte')} level={ui.levelUp} />
{/if}
