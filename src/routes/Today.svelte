<script lang="ts">
  import { tapExtras } from '../lib/progress-lazy';
  import { onDestroy, tick } from 'svelte';
  import Lazy from '../components/Lazy.svelte';
  import AreaRings from '../components/AreaRings.svelte';
  import FreezeSection from '../components/FreezeSection.svelte';
  import { rowXpNote } from '../core/xp';
  import LevelCard from '../components/LevelCard.svelte';
  import LevelLine from '../components/LevelLine.svelte';
  import MoodScale from '../components/MoodScale.svelte';
  import { buzz, TICK_BUZZ } from '../lib/game';
  import { logTap as amountTap } from '../lib/amount-log';
  import { setLevelPending } from '../db/game';
  import { welcomeDue } from '../lib/welcome';
  import AppShell from '../components/AppShell.svelte';
  import HabitRow from '../components/HabitRow.svelte';
  import TaskRow from '../components/TaskRow.svelte';
  import { taskSub } from '../lib/task-text';
  import { tickTask } from '../lib/task-tick';
  import Icon from '../components/Icon.svelte';
  import WeekStrip from '../components/WeekStrip.svelte';
  import {
    daysBetween,
    isDue,
    levelAt,
    lastLoggableDay,
    DUE_CAP,
    dueTasks,
    weeklyProgress,
    type ScheduledHabit,
  } from '../core';
  import { dayWithMonth, fromLocalDate, longDate, shortDate, weekdayName } from '../lib/dates';
  import GoalLine from '../components/GoalLine.svelte';
  import { columns, shownIds } from '../core/sections';
  import type { SectionId } from '../core/prefs';
  import { goalWeekFigure, goalWindow, linkCovers, weekStartOf, type Goal } from '../core';
  import { countText, tickEffect } from '../lib/goal-text';
  import { habits } from '../lib/habits.svelte';
  import { router } from '../lib/router.svelte';
  import { status } from '../lib/status.svelte';
  import { update } from '../lib/update.svelte';
  import { reversedText } from '../lib/freeze-text';
  import { TOAST_HOLD_MS, ui } from '../lib/ui.svelte';

  const active = $derived(habits.habits.filter((h) => !h.archived));
  const scheduled = $derived<ScheduledHabit[]>(
    active.map((h) => ({ id: h.id, schedules: habits.schedulesOf(h.id) })),
  );
  const archivedCount = $derived(habits.habits.length - active.length);
  const empty = $derived(habits.ready && active.length === 0);
  // A new device with nothing stored yet and no pull finished: say so (#94, #116); the empty Today only after one.
  const gettingHabits = $derived(empty && habits.habits.length === 0 && !habits.synced);

  // A tapped reminder: its habit's row scrolls into view and its tick box takes focus (P2-ReminderNotification 04).
  $effect(() => {
    const id = ui.focusHabit;
    if (!id || !habits.ready) return;
    void tick().then(() => {
      const box = document.querySelector<HTMLElement>(`.check[data-habit="${id}"]`);
      box?.scrollIntoView({ block: 'center' });
      box?.focus();
      ui.focusHabit = null;
    });
  });

  const day = $derived(habits.selected);
  const past = $derived(day !== habits.today);
  const rows = $derived(
    active
      .map((habit, i) => ({ habit, schedules: scheduled[i]!.schedules }))
      .filter((r) => isDue(r.schedules, day))
      .map((r) => ({
        habit: r.habit,
        done: habits.stateOf(r.habit.id, day) === 'done',
        amount:
          r.habit.kind === 'quantity'
            ? {
                total: habits.amountOf(r.habit.id, day),
                target: habits.targetOf(r.habit.id, day) ?? 0,
                unit: r.habit.unit ?? '',
              }
            : null,
        progress: weeklyProgress(
          r.schedules,
          habits.ticks,
          r.habit.id,
          day,
          habits.weekStart,
          habits.today,
        ),
      })),
  );
  const goalsOf = (id: string) =>
    habits
      .goalsOfHabit(id)
      .slice(0, 1)
      .map(({ goal, progress }) => ({
        id: goal.id,
        name: goal.name,
        text: habits.lineOf(goal) ?? countText(goal, progress.count),
        pct: progress.pct,
      }));
  // Every open goal some habit feeds, in the order the habits are listed: "Goals this week" in the laptop aside.
  const feeding = $derived.by(() => {
    const out: Goal[] = [];
    for (const h of active)
      for (const { goal } of habits.goalsOfHabit(h.id))
        if (!out.some((g) => g.id === goal.id)) out.push(goal);
    return out;
  });
  const due = $derived(dueTasks(habits.tasks, habits.today));
  $effect(() => () => (ui.taskPanel = null));
  // The row's XP note goes with a new day or a change of Game intensity.
  $effect(() => {
    void habits.today;
    void habits.settings.game;
    void habits.settings.full;
    ui.rowXp = null;
  });
  const order = $derived(shownIds(habits.prefs.sections, habits.prefs));
  const cols = $derived(columns(order));
  const showDue = $derived(
    habits.ready && !past && due.length > 0 && habits.prefs.tasks && order.includes('tasks'),
  );
  const textCtx = $derived({ today: habits.today, projects: habits.projects, goals: habits.goals });

  const doneCount = $derived(rows.filter((r) => r.done).length);
  const ago = $derived(daysBetween(day, habits.today));

  // The weekly target "just hit" shows in signal for the length of the toast hold.
  let hitId = $state<string | null>(null);
  // The goals the last tick moved: their bars show in signal for the same length of time.
  let hotGoals = $state<string[]>([]);
  let hitTimer: ReturnType<typeof setTimeout> | undefined;
  onDestroy(() => clearTimeout(hitTimer));

  function notSaved(
    id: string,
    name: string,
    date: string,
    wasDone: boolean,
    kind: 'full' | 'other',
  ) {
    const when = date === habits.today ? '' : ` for ${weekdayName(date)}`;
    ui.showError(
      wasDone ? `${name} is still marked done${when}` : `${name} wasn’t marked done${when}`,
      kind === 'full'
        ? 'This device is out of storage. Free up some space, then tap the box again.'
        : 'That change wasn’t saved on this device. Tap the box to try again.',
      undefined,
      `${id}|${date}`,
    );
  }

  // An amount habit (M11): the count changes at once; the toast and the rest follow from a file loaded after.
  function logTap(id: string, n = 1, action: 'add' | 'remove' = 'add') {
    ui.rowXp = null;
    amountTap(id, day, n, action, (ids) => {
      clearTimeout(hitTimer);
      hotGoals = ids;
      if (ids.length) hitTimer = setTimeout(() => (hotGoals = []), TOAST_HOLD_MS);
    });
  }
  function openLog(id: string, opener: HTMLElement, long = false) {
    if (long) buzz(TICK_BUZZ);
    ui.logFor = { id, date: day };
    ui.toggle('log', opener);
  }

  async function toggle(id: string) {
    const row = rows.find((r) => r.habit.id === id);
    if (!row) return;
    const date = day;
    const wasDone = row.done;
    const name = row.habit.name;
    const n = row.progress.done + 1;
    const hit = n === row.progress.target;
    clearTimeout(hitTimer);
    hitId = null;
    hotGoals = [];
    const weekOfDay = weekStartOf(date, habits.weekStart);
    const countsWeek = (goalId: string) => habits.movesOf(goalId).some((m) => m.week === weekOfDay);
    const before = habits
      .goalsOfHabit(id)
      .map((g) => [g.goal, g.progress.count, countsWeek(g.goal.id)] as const);
    const goalWeek = (goal: Goal) => {
      if (goal.type !== 'consistency') return undefined;
      const f = goalWeekFigure(
        goal,
        habits.links,
        { id, versions: habits.schedulesOf(id), events: habits.ticks },
        weekOfDay,
        { today: habits.today, weekStart: habits.weekStart },
      );
      return f && { done: f.done, target: f.target, endCut: f.endCut };
    };
    const counted = (goalId: string) => {
      const g = habits.goalsOfHabit(id).find((x) => x.goal.id === goalId);
      if (!g) return false;
      const w = goalWindow(g.goal);
      return linkCovers(g.link, date) && (!w.from || date >= w.from) && (!w.to || date <= w.to);
    };
    // Tapping the same box again is the retry: its failure toast is done with.
    if (ui.toast?.error && ui.toast.key === `${id}|${date}`) ui.dismissToast();
    ui.rowXp = null;
    const xpBefore = habits.xp.total;
    const gain = wasDone ? 0 : habits.gainOf({ habit_id: id, local_date: date });
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const result = await habits.toggle(id, date);
    if (!result.ok) {
      notSaved(id, name, date, wasDone, result.kind);
      return;
    }
    if (wasDone) {
      // Unticking shows no toast, and the one for this habit's tick has nothing left to undo.
      // An error toast from an earlier tap stays: it reports a write that didn't happen.
      if (!ui.toast?.error) ui.dismissToast();
      return;
    }
    buzz(TICK_BUZZ);
    const effect = tickEffect(
      name,
      { done: n, target: row.progress.target, hit },
      before.map(([goal, count, weekBefore]) => ({
        goal,
        before: count,
        weekBefore,
        weekAfter: countsWeek(goal.id),
        weekGoal: goalWeek(goal),
        after: habits.goalsOfHabit(id).find((g) => g.goal.id === goal.id)?.progress.count ?? count,
        counts: counted(goal.id),
      })),
      date === habits.today ? undefined : weekdayName(date),
    );
    if (hit || effect.hot.length) {
      hitId = hit ? id : null;
      hotGoals = effect.hot;
      hitTimer = setTimeout(() => {
        hitId = null;
        hotGoals = [];
      }, TOAST_HOLD_MS);
    }
    // A quest this tick finished and an achievement it unlocked join the toast (M12).
    const more = await tapExtras();
    const gained = (habits.settings.game ? gain : 0) + more.xp;
    const note = habits.settings.game && habits.settings.full ? rowXpNote(gain) : null;
    if (note) ui.rowXp = { id, date, text: note };
    const undo = () => {
      if (hitId === id) hitId = null;
      hotGoals = [];
      void habits.setDone(id, date, false).then((r) => {
        if (!r.ok) notSaved(id, name, date, true, r.kind);
      });
    };
    // A tick that levels up shows its toast once the Level-up screen has closed (#80).
    const crosses = gained > 0 && levelAt(xpBefore + gained).level > levelAt(xpBefore).level;
    // Recorded before the file is asked for, so a file that fails to load loses nothing: the next
    // open on Today offers the level (this device's own tap only, never a pulled level).
    if (crosses)
      await habits.enqueue((db) =>
        setLevelPending(db, levelAt(xpBefore + gained).level, levelAt(xpBefore).level),
      );
    // If the lazy file can't be had the celebration is skipped; the tick's toast is not.
    const leveled =
      crosses &&
      (await import('../lib/game-write')
        .then((m) => m.levelUpFor(xpBefore, gained, opener))
        .catch(() => false));
    // Signed out while the file loaded: the toast names the account that left.
    if (!habits.ready) return;
    if (leveled) ui.holdToast(effect.title, effect.line, undo, gained, more.lines);
    else ui.showToast(effect.title, effect.line, undo, gained, more.lines);
  }

  const todayDate = $derived(fromLocalDate(habits.today));

  // Welcome back replaces Today once, on the first open after a gap of 7 days.
  let welcomeChecked = false;
  // False until the welcome decision is made, so a pending Level-up never shows beside it.
  let welcomeDecided = $state(false);
  $effect(() => {
    // Wait for a pull to have finished in this session (or for the device to be offline): until
    // then the log may be missing what other devices logged.
    if (!habits.ready || habits.welcomeSeen === undefined || welcomeChecked) return;
    if (!habits.pulled && navigator.onLine) return;
    // A tab nobody is looking at waits: it is judged when it becomes visible (the store reloads).
    if (!habits.visible) return;
    welcomeChecked = true;
    const seenBefore = habits.welcomeSeen;
    if (!welcomeDue(habits.lastCheckin, habits.today, seenBefore)) {
      welcomeDecided = true;
      return;
    }
    // Only the tab whose write set the mark shows it, and only if the gap still stands when it
    // lands (a tick in the meantime ends it).
    void habits.markWelcome().then((won) => {
      if (won && welcomeDue(habits.lastCheckin, habits.today, seenBefore) && !ui.levelUp)
        ui.welcome = true;
      welcomeDecided = true;
    });
  });
  // A level this device crossed whose screen never showed is offered on the first load, on Today
  // only. The file is fetched first and a failure is silent: the level stays pending for the next open.
  let levelChecked = false;
  $effect(() => {
    if (!habits.ready || levelChecked) return;
    // Welcome back and a Level-up never show together: when a welcome may be due the level waits
    // for its decision, and stays pending for the next open if the welcome shows.
    if (!welcomeDecided && welcomeDue(habits.lastCheckin, habits.today, habits.welcomeSeen ?? null))
      return;
    levelChecked = true;
    const level = habits.takePendingLevel();
    if (level === null) return;
    void import('../components/LevelUp.svelte').then(
      () => {
        if (habits.ready && router.route === '/' && !ui.levelUp && !ui.welcome) ui.levelUp = level;
      },
      () => {},
    );
  });
  onDestroy(() => {
    ui.welcome = false;
    ui.rowXp = null;
  });
  // A toast held for a Level-up appears once the screen is closed and Today is showing.
  $effect(() => {
    if (ui.heldToast && !ui.levelUp) ui.releaseToast();
  });
  const showMood = $derived(habits.ready && !empty && !past);
  const showAreas = $derived(showMood && order.includes('areas'));
  const showMoodRow = $derived(showMood && order.includes('mood'));
  // Freezes (M10): the balance row and prompt need the game layer on; covered days count either way.
  const showFreeze = $derived(showMood && habits.settings.game && order.includes('freezes'));
  const reversed = $derived(habits.settings.game ? habits.reversedUnseen : []);
  // The first Today of a new week announces the freeze last week earned (once per device).
  $effect(() => {
    if (habits.ready && !empty) void habits.judgeFreeze();
  });
  async function acknowledge() {
    const m = await import('../lib/area-write');
    await m.acknowledgeReversed(reversed.map((r) => r.id));
  }
  const sunday = $derived(habits.reviewDue);
  const showAside = $derived(
    empty || feeding.length > 0 || (ui.laptop && habits.ready && !gettingHabits && !past),
  );
</script>

{#snippet howItWorks()}
  <div class="section-head"><span class="label">How it works</span></div>
  <div class="how">
    <div class="how-step">
      <span class="n">01</span>
      <div>
        <b>Add a habit with a “when”</b><span class="t">“After dinner” beats “sometime”.</span>
      </div>
    </div>
    <div class="how-step">
      <span class="n">02</span>
      <div>
        <b>Link it to a goal</b><span class="t">
          A goal with a finish line: “48 workouts by March”.
        </span>
      </div>
    </div>
    <div class="how-step">
      <span class="n">03</span>
      <div>
        <b>Tick it</b><span class="t">
          Each tick shows the goal move. Missed days never reset anything.
        </span>
      </div>
    </div>
  </div>
{/snippet}

{#snippet goalsThisWeek()}
  <div class="aside-goals">
    <div class="section-head"><span class="label">Goals this week</span></div>
    {#each feeding as g (g.id)}
      <div class="aside-goal">
        <GoalLine
          id={g.id}
          name={g.name}
          text={habits.lineOf(g) ?? countText(g, habits.progressOf(g).count)}
          pct={habits.progressOf(g).pct}
          hot={hotGoals.includes(g.id)}
        />
      </div>
    {/each}
  </div>
{/snippet}

{#snippet sundayBanner()}
  <div class="banner signal">
    <Icon name="results" size={18} />
    <span>
      {weekdayName(habits.today) === 'Sunday' ? 'It’s Sunday. ' : ''}Your week is ready to review.
    </span>
    <a class="banner-action" href="/results" onclick={(e) => router.click(e, '/results')}>
      Review
    </a>
  </div>
{/snippet}

{#snippet reversedBanner()}
  <div class="banner reversed">
    <Icon name="snow" size={18} />
    <span>{reversedText(reversed.map((r) => r.date))}</span>
    <button type="button" onclick={acknowledge}>OK</button>
  </div>
{/snippet}

{#snippet updateBanner()}
  <div class="banner">
    <Icon name="sync" size={18} />
    <span>GritHouse has an update. It takes a second.</span>
    <button type="button" onclick={() => update.now()}>Update</button>
  </div>
{/snippet}

{#snippet syncBanner()}
  <div class="banner">
    <Icon name="sync" size={18} />
    <span>Changes aren’t syncing. They’re saved on this device.</span>
    <button type="button" onclick={() => void status.retryEngine?.()}>Try again</button>
  </div>
{/snippet}

{#snippet tasksDue()}
  <div class="task-list">
    <div class="section-head">
      <span class="label">Tasks due</span>
      <span class="label muted num">{due.length}</span>
    </div>
    {#each due.slice(0, DUE_CAP) as t (t.id)}
      <TaskRow
        task={t}
        lines={2}
        sub={taskSub(t, textCtx, { where: true, date: 'unlessToday' })}
        ontoggle={(opener) => tickTask(t, opener)}
        onopen={ui.laptop ? () => (ui.taskPanel = t.id) : undefined}
      />
    {/each}
    {#if due.length > DUE_CAP}
      <div class="due-more">
        <button
          type="button"
          class="btn-text"
          onclick={() => {
            ui.tasksTab = 'today';
            router.go('/tasks');
          }}
        >
          All {due.length} in Tasks › Today
        </button>
      </div>
    {/if}
  </div>
{/snippet}

{#snippet editLink()}
  <div class="section-edit">
    <a class="btn-text" href="/today/sections" onclick={(e) => router.click(e, '/today/sections')}>
      Edit Today’s sections
    </a>
  </div>
{/snippet}

{#snippet section(id: SectionId)}
  {#if id === 'areas'}
    {#if showAreas}<AreaRings />{/if}
  {:else if id === 'mood'}
    {#if showMoodRow}<MoodScale />{/if}
  {:else if id === 'tasks'}
    {#if showDue}{@render tasksDue()}{/if}
  {:else if id === 'freezes'}
    {#if showFreeze}<FreezeSection />{/if}
  {:else if id === 'reading'}
    <Lazy load={() => import('../components/TodayReading.svelte')} />
  {:else if id === 'habits'}
    {@render habitsBlock()}
  {/if}
{/snippet}

{#snippet habitsBlock()}
  <div class="habit-list">
    <div class="section-head">
      <span class="label">{past ? 'Scheduled that day' : 'Habits'}</span>
      <span class="label muted num">{rows.length}{past ? '' : ' today'}</span>
    </div>
    {#each rows as r (r.habit.id)}
      <HabitRow
        habit={r.habit}
        done={r.done}
        amount={r.amount
          ? { ...r.amount, days: { done: r.progress.done, target: r.progress.target } }
          : undefined}
        onplus={() => logTap(r.habit.id)}
        onminus={() => logTap(r.habit.id, 1, 'remove')}
        onlog={(opener) => openLog(r.habit.id, opener)}
        onlong={(opener) => openLog(r.habit.id, opener, true)}
        progress={r.progress}
        when={past ? `on ${weekdayName(day)}` : 'today'}
        {past}
        justHit={hitId === r.habit.id && r.done}
        goals={goalsOf(r.habit.id)}
        hotGoal={hotGoals}
        xpNote={ui.rowXp?.id === r.habit.id &&
        ui.rowXp.date === day &&
        habits.settings.game &&
        habits.settings.full
          ? ui.rowXp.text
          : undefined}
        ontoggle={() => toggle(r.habit.id)}
        onlink={(opener) => {
          ui.linkHabit = r.habit.id;
          ui.toggle('link', opener);
        }}
      />
    {:else}
      <div class="empty-day">
        {#if past}
          <span class="a">Nothing was scheduled on {weekdayName(day)}.</span>
          <span class="b">
            Habits count only on their set days, and only from the day they were added.
          </span>
        {:else}
          <span class="a">Nothing due today.</span>
          <span class="b">Your habits are set for other days.</span>
        {/if}
      </div>
    {/each}
  </div>
  {#if !past}
    <div class="habit-actions">
      <a class="btn-text" href="/habits/new" onclick={(e) => router.click(e, '/habits/new')}>
        + Add a habit
      </a>
      <a class="btn-text" href="/habits" onclick={(e) => router.click(e, '/habits')}>
        All habits
      </a>
    </div>
  {/if}
{/snippet}

{#snippet todayAside()}
  <div class="aside-stack">
    {#if showMood && ui.laptop}
      {#if sunday}{@render sundayBanner()}{/if}
      {#if habits.settings.game}{#if habits.settings.full}<LevelCard />{:else}<LevelLine
          />{/if}{/if}
      {#if habits.settings.game && habits.settings.full}
        <Lazy load={() => import('../components/TodayQuest.svelte')} />
      {/if}
    {/if}
    {#if ui.laptop}
      {#each cols.aside as id (id)}{@render section(id)}{/each}
    {/if}
    {#if feeding.length}{@render goalsThisWeek()}{/if}
    {#if ui.laptop && habits.ready && !empty && !past}{@render editLink()}{/if}
  </div>
{/snippet}

{#if ui.welcome}
  <Lazy
    load={() => import('../components/WelcomeBack.svelte')}
    ondone={() => (ui.welcome = false)}
  />
{:else}
  <AppShell
    title={past && habits.ready ? weekdayName(day) : 'Today'}
    dateRight={empty ? shortDate(todayDate) : ''}
    dateLabel={empty ? longDate(todayDate) : ''}
    label={habits.ready && !empty
      ? past
        ? `${ago} ${ago === 1 ? 'day' : 'days'} ago`
        : longDate(todayDate)
      : ''}
    status={habits.ready && rows.length ? `${doneCount} of ${rows.length} done` : ''}
    compact={past && habits.ready}
    aside={gettingHabits ? undefined : empty ? howItWorks : showAside ? todayAside : undefined}
  >
    {#if gettingHabits}
      <div class="page-body" style="display: flex; flex-direction: column; gap: 16px;">
        <div class="empty">
          {#if status.online}
            <h2 class="title2">Getting your habits from your account…</h2>
            <p class="body">
              {status.engineFailed
                ? 'Syncing couldn’t start on this device.'
                : status.failure
                  ? 'Your account can’t be reached right now. GritHouse keeps trying.'
                  : 'This is the first sync on this device. It takes a moment.'}
            </p>
            {#if status.engineFailed}
              <button
                type="button"
                class="btn btn-secondary btn-inline"
                onclick={() => void status.retryEngine?.()}
              >
                Try again
              </button>
            {/if}
          {:else}
            <h2 class="title2">Your habits will appear when this device is online.</h2>
          {/if}
        </div>
      </div>
    {:else if empty}
      <div class="page-body" style="display: flex; flex-direction: column; gap: 16px;">
        <div class="empty">
          <h2 class="title2">Start with one habit you already half-do.</h2>
          <p class="body">
            Link it to a goal you care about. Every tick then shows that goal move.
          </p>
        </div>
        <div class="example-row" aria-hidden="true">
          <span class="example-box"></span>
          <div class="example-body">
            <span class="row-title">Read 20 pages</span>
            <span class="when">In bed, before lights out</span>
            <span class="goal-line">
              <Icon name="arrow-right" size={12} stroke={2.5} />Read 12 books in 2027 · 0/12
            </span>
          </div>
        </div>
        <div class="empty-actions">
          <a
            class="btn btn-primary btn-inline"
            href="/habits/new"
            onclick={(e) => router.click(e, '/habits/new')}
          >
            <span>Add a habit</span><Icon name="plus" stroke={2.5} />
          </a>
          <a
            class="btn btn-secondary btn-inline"
            href="/goals/new"
            onclick={(e) => router.click(e, '/goals/new')}
          >
            <span>Set a goal first</span>
          </a>
          {#if archivedCount > 0}
            <div class="center-action">
              <a class="btn-text" href="/habits" onclick={(e) => router.click(e, '/habits')}>
                All habits · {archivedCount} archived
              </a>
            </div>
          {/if}
        </div>
        {#if showDue}{@render tasksDue()}{/if}
        <span class="tip phone-only">
          Tip: a habit with a “when” works better than one without. “After dinner” beats “sometime”.
        </span>
      </div>
    {:else if habits.ready}
      {#if reversed.length}{@render reversedBanner()}{/if}
      <div class="strip-wrap"><WeekStrip {scheduled} /></div>
      {#if past}
        <div class="banner past">
          <Icon name="calendar" />
          <span>Logging for <b>{dayWithMonth(day)}</b></span>
          <button type="button" onclick={() => (habits.selected = habits.today)}>
            Back to today
          </button>
        </div>
      {/if}
      {#if past && habits.freeze.covered.has(day)}
        <div class="banner plain">
          <Icon name="snow" />
          <span>{weekdayName(day)} is covered by a freeze.</span>
        </div>
      {/if}
      {#if status.engineFailed}{@render syncBanner()}{/if}
      {#if update.banner && ui.laptop}{@render updateBanner()}{/if}
      {#if showMood && !ui.laptop}
        {#if habits.settings.game}{#if habits.settings.full}<LevelCard />{:else}<LevelLine
            />{/if}{/if}
        {#if habits.settings.game && habits.settings.full}
          <Lazy load={() => import('../components/TodayQuest.svelte')} />
        {/if}
        {#if sunday}{@render sundayBanner()}{/if}
        {#if update.banner}{@render updateBanner()}{/if}
      {:else if update.banner && !ui.laptop}
        {@render updateBanner()}
      {/if}
      {#if ui.laptop}
        {@render habitsBlock()}
      {:else}
        {#each order as id (id)}{@render section(id)}{/each}
      {/if}
      <span class="tip foot">
        {#if past}
          {weekdayName(day)} is judged by the schedule you had on {weekdayName(day)}. You can log it
          until {dayWithMonth(lastLoggableDay(day))}.
        {:else}
          Missed a day? Tap it in the week strip to log it: any of the last 7 days. Nothing resets.
        {/if}
      </span>
      {#if !ui.laptop && !past}{@render editLink()}{/if}
    {/if}
  </AppShell>
  {#if ui.laptop && ui.taskPanel}
    <Lazy
      load={() => import('../components/TaskPanel.svelte')}
      sheet={{ title: 'Task' }}
      id={ui.taskPanel}
      onclose={() => ui.closeTaskPanel()}
    />
  {/if}
{/if}
