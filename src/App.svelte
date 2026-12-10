<script lang="ts">
  import { settleLater } from './lib/progress-lazy';
  import { onMount, tick, untrack, type Component } from 'svelte';
  import { applyAppearance, watchPhoneTheme } from './lib/appearance';
  import { auth } from './lib/auth.svelte';
  import { focusNewScreen } from './lib/focus';
  import { preloadNow, preloadScreens } from './lib/preload';
  import { chunkLoaded, importAgain, reloadOnce } from './lib/reload';
  import CaptureSheet from './components/CaptureSheet.svelte';
  import Lazy from './components/Lazy.svelte';
  import { router } from './lib/router.svelte';
  import { idsOf, type Route } from './lib/route';
  import ModuleOff from './components/ModuleOff.svelte';
  import NotFound from './components/NotFound.svelte';
  import { moduleOf, offModuleOf, type ModuleId } from './lib/modules';
  import TitleOnly from './components/TitleOnly.svelte';
  import { status } from './lib/status.svelte';
  import { createDb, dbNameFor, loadRecordContext, type GritDb } from './db';
  import type { SyncEngine } from './sync/engine';
  import SyncSheet from './components/SyncSheet.svelte';
  import LoadFailed from './components/LoadFailed.svelte';
  import DataError from './components/DataError.svelte';
  import { ui } from './lib/ui.svelte';
  import { habits } from './lib/habits.svelte';
  import { listenForReminderTaps } from './lib/notification-open';
  import { HINT_KEY } from './lib/reminder-hint';
  import { shortDate, fromLocalDate, weekdayName } from './lib/dates';
  import type { HelpScreen } from './lib/help';
  import { OTHER_BROWSER } from './lib/magic-link';
  import { isPendingFresh, readPendingSentAt } from './lib/pending-email';
  import { pageTitle, routeName, tabOf, type ScreenName } from './lib/titles';
  import { tabName } from './core/prefs';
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

  // A module switched off elsewhere leaves an open screen of it alone: the switch is read when a
  // route is entered, never reactively.
  let offModule = $state<ModuleId | null>(null);
  $effect(() => {
    const r = router.route;
    offModule = untrack(() => offModuleOf(r, habits.prefs));
  });

  // The screen on show: the route once its file has arrived (below).
  let shownRoute = $state<Route | null>(null);
  let waited = $state(false);

  // Move focus to the new screen's h1 when the screen changes (not on first load).
  const screen = $derived(
    auth.status === 'signed-in'
      ? (shownRoute ?? 'loading')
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
      const area = router.areaId && !router.areaEditing ? habits.area(router.areaId) : undefined;
      const project =
        router.projectId && !router.route.endsWith('/edit')
          ? habits.project(router.projectId)
          : undefined;
      return goal ? goal.name : area ? area.name : project ? project.name : routeName(router.route);
    }
    return checkEmailFor
      ? 'Check your email'
      : router.route === '/not-found'
        ? 'Not found'
        : 'Sign in';
  });
  // A renamed tab names its main screen in the title; Help keeps the default words.
  const titleName = $derived.by(() => {
    const tab = auth.status === 'signed-in' ? tabOf(router.route) : null;
    return tab && name === routeName(router.route) ? tabName(habits.prefs, tab) : name;
  });
  $effect(() => {
    if (auth.status !== 'loading')
      document.title = pageTitle(
        ui.loadFailed ? 'Couldn’t load' : titleName,
        auth.status === 'signed-in' ? habits.hubName : null,
      );
  });

  const linkTitle = $derived.by(() => {
    const goal = ui.linkGoal ? habits.goal(ui.linkGoal) : undefined;
    const habit = ui.linkHabit ? habits.habit(ui.linkHabit) : undefined;
    return goal ? `Link habits to “${goal.name}”` : habit ? `Link “${habit.name}”` : 'Link';
  });

  const logTitle = $derived.by(() => {
    const at = ui.logFor;
    const habit = at && habits.habit(at.id);
    if (!habit) return 'Log';
    return `Log ${habit.name}${at.date === habits.today ? '' : ` for ${weekdayName(at.date)}`}`;
  });

  const help = $derived.by((): { screen: HelpScreen; title: string } => {
    const title = name;
    if (auth.status !== 'signed-in') return { screen: 'signin', title };
    const route = router.route;
    if (ui.noTab) return { screen: 'today', title };
    if (route === '/settings') return { screen: 'settings', title };
    if (
      route === '/appearance/hub-name' ||
      route === '/appearance/tab-names' ||
      route === '/appearance/level-names'
    )
      return { screen: 'names', title };
    if (route === '/appearance/mood-words') return { screen: 'mood-words', title };
    if (route.startsWith('/journal') || route.startsWith('/settings/journal'))
      return { screen: 'journal', title };
    if (route === '/habits') return { screen: 'habits', title };
    if (route === '/results') return { screen: 'results', title };
    if (route === '/quests') return { screen: 'quests', title };
    if (route === '/appearance/week-start') return { screen: 'week-start', title };
    if (route === '/appearance/journal-tags') return { screen: 'journal-tags', title };
    if (route === '/trends') return { screen: 'trends', title };
    if (route === '/appearance') return { screen: 'appearance', title };
    if (route === '/more') return { screen: 'more', title };
    if (route === '/today/sections') return { screen: 'sections', title };
    if (route === '/achievements') return { screen: 'achievements', title };
    if (route === '/reminders') return { screen: 'reminders', title };
    if (route === '/areas') return { screen: 'areas', title };
    if (router.areaId && !router.areaEditing) return { screen: 'area', title };
    if (route.startsWith('/lists/')) return { screen: 'lists', title };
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
    listenForReminderTaps();
  });

  // A device that asked for reminders checks its subscription on every open (quietly re-subscribing
  // one the server dropped). The hint keeps a device that never did from fetching the code.
  $effect(() => {
    if (auth.status !== 'signed-in' || !habits.ready) return;
    try {
      if (localStorage.getItem(HINT_KEY) !== '1') return;
    } catch {
      return;
    }
    void import('./lib/reminders.svelte').then((m) => m.reminders.use());
  });

  // The boot row from index.html goes as soon as the app knows who is here.
  $effect(() => {
    if (auth.status !== 'loading') document.getElementById('boot')?.remove();
  });

  type View =
    | 'today'
    | 'goal-editor'
    | 'goals'
    | 'tasks'
    | 'task'
    | 'lists'
    | 'appearance'
    | 'project-editor'
    | 'project'
    | 'results'
    | 'quests'
    | 'achievements'
    | 'settings'
    | 'trends'
    | 'sections'
    | 'hub-name'
    | 'tab-names'
    | 'level-names'
    | 'week-start'
    | 'mood-words'
    | 'journal-tags'
    | 'reminders'
    | 'areas'
    | 'area-editor'
    | 'area'
    | 'journal'
    | 'journal-settings'
    | 'more'
    | 'deleted'
    | 'habits'
    | 'habit-editor'
    | 'not-found';

  function viewOf(route: Route, laptop: boolean): View {
    const ids = idsOf(route);
    if (route === '/not-found') return 'not-found';
    if (route === '/goals/new' || ids.goalEditing) return 'goal-editor';
    if (route.startsWith('/goals')) return 'goals';
    if (route === '/tasks' || (ids.taskId && laptop)) return 'tasks';
    if (ids.taskId) return 'task';
    if (route.startsWith('/lists/')) return 'lists';
    if (route === '/projects/new' || ids.projectEditing) return 'project-editor';
    if (ids.projectId) return 'project';
    if (route === '/results') return 'results';
    if (route === '/quests') return 'quests';
    if (route === '/achievements') return 'achievements';
    if (route === '/more') return 'more';
    if (route === '/trends') return 'trends';
    if (route === '/today/sections') return 'sections';
    if (route === '/appearance') return 'appearance';
    if (route === '/appearance/hub-name') return 'hub-name';
    if (route === '/appearance/tab-names') return 'tab-names';
    if (route === '/appearance/level-names') return 'level-names';
    if (route === '/appearance/week-start') return 'week-start';
    if (route === '/appearance/mood-words') return 'mood-words';
    if (route === '/appearance/journal-tags') return 'journal-tags';
    if (route.startsWith('/journal')) return 'journal';
    if (route.startsWith('/settings/journal')) return 'journal-settings';
    if (route === '/reminders') return 'reminders';
    if (route === '/areas') return 'areas';
    if (route === '/areas/new' || ids.areaEditing) return 'area-editor';
    if (ids.areaId) return 'area';
    if (route === '/settings') return 'settings';
    if (route === '/settings/deleted') return 'deleted';
    if (route === '/habits') return 'habits';
    if (route === '/habits/new' || ids.habitId) return 'habit-editor';
    return 'today';
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type Chunk = () => Promise<{ default: Component<any> }>;
  const CHUNKS: Partial<Record<View, Chunk>> = {
    'goal-editor': () => import('./routes/GoalEditor.svelte'),
    goals: () => import('./routes/Goals.svelte'),
    tasks: () => import('./routes/Tasks.svelte'),
    task: () => import('./routes/TaskScreen.svelte'),
    lists: () => import('./routes/Lists.svelte'),
    'project-editor': () => import('./routes/ProjectEditor.svelte'),
    project: () => import('./routes/Project.svelte'),
    results: () => import('./routes/Results.svelte'),
    quests: () => import('./routes/Quests.svelte'),
    achievements: () => import('./routes/Achievements.svelte'),
    settings: () => import('./routes/Settings.svelte'),
    trends: () => import('./routes/Trends.svelte'),
    sections: () => import('./routes/Sections.svelte'),
    appearance: () => import('./routes/Appearance.svelte'),
    'hub-name': () => import('./routes/HubName.svelte'),
    'tab-names': () => import('./routes/TabNames.svelte'),
    'level-names': () => import('./routes/LevelNames.svelte'),
    'week-start': () => import('./routes/WeekStart.svelte'),
    'mood-words': () => import('./routes/MoodWords.svelte'),
    'journal-tags': () => import('./routes/JournalTags.svelte'),
    reminders: () => import('./routes/Reminders.svelte'),
    areas: () => import('./routes/Areas.svelte'),
    'area-editor': () => import('./routes/AreaEditor.svelte'),
    area: () => import('./routes/Area.svelte'),
    more: () => import('./routes/More.svelte'),
    journal: () => import('./routes/Journal.svelte'),
    'journal-settings': () => import('./routes/JournalSettings.svelte'),
    deleted: () => import('./routes/Deleted.svelte'),
    habits: () => import('./routes/Habits.svelte'),
    'habit-editor': () => import('./routes/HabitEditor.svelte'),
  };

  // A screen's first visit (#94): the old screen stays until the new one's file has arrived; after
  // 300 ms only the new screen's title row shows. Nothing before that, never a spinner.
  $effect(() => {
    const route = router.route;
    if (auth.status !== 'signed-in') {
      shownRoute = null;
      return;
    }
    const load = CHUNKS[viewOf(route, ui.laptop)];
    if (!load) {
      shownRoute = route;
      waited = false;
      return;
    }
    let live = true;
    const timer = setTimeout(() => {
      if (live) waited = true;
    }, 300);
    const settle = () => {
      if (!live) return;
      chunkLoaded(String(load));
      clearTimeout(timer);
      waited = false;
      shownRoute = route;
    };
    load().then(settle, () => {
      if (!live) return;
      clearTimeout(timer);
      waited = false;
      // As a screen's own Lazy would: one reload to fetch the new build, then the failed screen.
      const offline = !navigator.onLine;
      if (!reloadOnce(String(load))) ui.loadFailed = { offline, key: String(load) };
    });
    return () => {
      live = false;
      clearTimeout(timer);
      waited = false;
    };
  });

  /** A habit or goal editor's subject is stored (or was, since this screen opened: deleting it from its own editor must not flash Not found). */
  function stored(route: Route): boolean {
    const ids = idsOf(route);
    if (ids.habitId) return !!habits.habit(ids.habitId);
    if (ids.goalEditing) return !!habits.goal(ids.goalId!);
    if (ids.areaId) return !!habits.area(ids.areaId);
    return true;
  }
  let latchedFor = $state<Route | null>(null);
  $effect(() => {
    const r = shownRoute;
    untrack(() => {
      if (latchedFor !== null && latchedFor !== r) latchedFor = null;
    });
    if (r && stored(r)) untrack(() => (latchedFor = r));
  });

  // Theme, accent and spacing: the account's preferences (this device's last known ones until they load).
  $effect(() => {
    const p = habits.prefs;
    applyAppearance(p);
    if (p.theme === 'match') return watchPhoneTheme(() => applyAppearance(p));
  });

  // Celebrations off: the tick, the goal bar and the level-up fade run instantly.
  $effect(() => {
    document.documentElement.toggleAttribute('data-calm', !habits.settings.celebrations);
  });

  $effect(() => {
    if (auth.status === 'signed-in' && habits.ready) preloadScreens();
  });

  // Once a session, after a pull has finished (or offline) and Welcome back has had its say: whatever
  // the log already earns is recorded and announced once (achievements from history, quests finished
  // by ticks made late or on another device).
  let caughtUp = false;
  $effect(() => {
    if (auth.status !== 'signed-in' || !habits.ready) {
      caughtUp = false;
      return;
    }
    if (caughtUp || ui.welcome) return;
    if (!habits.pulled && navigator.onLine) return;
    const timer = setTimeout(() => {
      caughtUp = true;
      settleLater();
    }, 600);
    return () => clearTimeout(timer);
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

  // A sync file that fails to load is tried again under a fresh URL, then the page reloads once;
  // never swallowed with the database errors, because nothing would ever sync.
  let bootError: unknown = null;
  async function loadBoot() {
    const load = () => import('./sync/boot');
    try {
      const m = await load();
      chunkLoaded('sync-engine');
      return m;
    } catch (e) {
      try {
        const m = await importAgain(load, e);
        chunkLoaded('sync-engine');
        return m;
      } catch (again) {
        bootError = again;
        reloadOnce('sync-engine');
        throw again;
      }
    }
  }

  function openAccount(id: string): () => void {
    dataError = false;
    const db: GritDb = createDb(dbNameFor(id));
    let stopStatus = status.start(db, null);
    let engine: SyncEngine | null = null;
    let stopHabits = () => {};
    let closed = false;
    async function begin(
      boot: typeof import('./sync/boot'),
      ctx: Awaited<ReturnType<typeof loadRecordContext>>,
    ) {
      const made = await boot.createEngine(db, ctx);
      engine = made;
      stopStatus();
      stopStatus = status.start(db, engine);
      status.engineFailed = false;
      status.retryEngine = null;
      engine.start();
    }
    // Sync starts as soon as the account's data is open, whether or not the network is up: it
    // waits for a connection by itself.
    void loadRecordContext(db, id)
      .then(async (ctx) => {
        if (closed) return;
        let boot: typeof import('./sync/boot');
        try {
          boot = await loadBoot();
        } catch {
          if (closed) return;
          status.engineFailed = true;
          status.retryEngine = async () => {
            try {
              const m = await importAgain(() => import('./sync/boot'), bootError);
              chunkLoaded('sync-engine');
              if (!closed) await begin(m, ctx);
            } catch (again) {
              bootError = again;
            }
          };
          return;
        }
        if (closed) return;
        await begin(boot, ctx);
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
      status.engineFailed = false;
      status.retryEngine = null;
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
    {#if waited}
      <TitleOnly route={router.route} />
    {:else if shownRoute}
      {@const route = shownRoute}
      {@const ids = idsOf(route)}
      {@const view = viewOf(route, ui.laptop)}
      {#if offModule && moduleOf(route) === offModule}
        <ModuleOff module={offModule} title={routeName(route)} />
      {:else if view === 'today'}
        <Today />
      {:else if view === 'not-found'}
        <NotFound kind="page" />
      {:else if view === 'goals' || view === 'results' || view === 'quests' || view === 'achievements' || view === 'settings' || view === 'reminders' || view === 'more' || view === 'areas' || view === 'trends' || view === 'sections' || view === 'appearance' || view === 'hub-name' || view === 'tab-names' || view === 'level-names' || view === 'week-start' || view === 'mood-words' || view === 'journal-tags'}
        <Lazy load={CHUNKS[view]!} />
      {:else if habits.ready}
        {#if view === 'area' || (view === 'area-editor' && ids.areaEditing)}
          {#if !stored(route) && latchedFor !== route}
            <NotFound kind="area" id={ids.areaId!} {route} />
          {:else}
            {#key route}<Lazy load={CHUNKS[view]!} />{/key}
          {/if}
        {:else if view === 'area-editor'}
          {#key route}<Lazy load={CHUNKS[view]!} />{/key}
        {:else if view === 'habit-editor' || view === 'goal-editor' || view === 'project-editor'}
          {#if view === 'habit-editor' && ids.habitId && !stored(route) && latchedFor !== route}
            <NotFound kind="habit" id={ids.habitId} {route} />
          {:else if view === 'goal-editor' && ids.goalEditing && !stored(route) && latchedFor !== route}
            <NotFound kind="goal" id={ids.goalId!} {route} />
          {:else}
            {#key route}<Lazy load={CHUNKS[view]!} />{/key}
          {/if}
        {:else}
          <Lazy load={CHUNKS[view]!} />
        {/if}
      {/if}
    {/if}
  {:else if auth.status === 'signed-out'}
    {#if router.route === '/not-found' && !checkEmailFor}
      <NotFound kind="page" />
    {:else if checkEmailFor}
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
  {:else if ui.panel === 'notify-how'}
    <Lazy
      sheet={{ title: 'Allow notifications', modal: true }}
      load={() => import('./components/NotifyHowSheet.svelte')}
    />
  {:else if ui.panel === 'iphone-how'}
    <Lazy
      sheet={{ title: 'Add GritHouse to your Home Screen', modal: true }}
      load={() => import('./components/HomeScreenSheet.svelte')}
    />
  {:else if ui.panel === 'freeze' && ui.freezeDay}
    <Lazy
      sheet={{ title: `Use a freeze on ${weekdayName(ui.freezeDay)}?`, modal: true }}
      load={() => import('./components/FreezeSheet.svelte')}
    />
  {:else if ui.panel === 'projects' && ui.projects}
    <Lazy
      sheet={{ title: 'Add projects', modal: true }}
      load={() => import('./components/ProjectsSheet.svelte')}
    />
  {:else if ui.panel === 'achievement' && ui.achievement}
    <Lazy
      sheet={{ title: ui.achievement.title }}
      load={() => import('./components/AchievementSheet.svelte')}
    />
  {:else if ui.panel === 'log' && ui.logFor}
    <Lazy sheet={{ title: logTitle }} load={() => import('./components/LogSheet.svelte')} />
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
