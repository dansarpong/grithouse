<script lang="ts">
  import { tick } from 'svelte';
  import {
    closedOn,
    goalWeekFigure,
    paceNeeded,
    ticksPerWeek,
    weekStartOf,
    weeklyProgress,
    type Goal,
  } from '../core';
  import { dayMonth, fromLocalDate, shortDate } from '../lib/dates';
  import {
    closedText,
    goalFacts,
    reachedText,
    ruleText,
    weekCells,
    weeksLabel,
  } from '../lib/goal-detail';
  import { goalMeta, unitText } from '../lib/goal-text';
  import { habitSub } from '../lib/habit-text';
  import { failureKind, habits } from '../lib/habits.svelte';
  import { router } from '../lib/router.svelte';
  import { ui } from '../lib/ui.svelte';
  import AlertBanner from './AlertBanner.svelte';
  import AreaTag from './AreaTag.svelte';
  import GoalBar from './GoalBar.svelte';
  import HelpButton from './HelpButton.svelte';
  import Icon from './Icon.svelte';
  import StatusTag from './StatusTag.svelte';

  let {
    goal,
    pane = false,
    neighbour,
  }: { goal: Goal; pane?: boolean; neighbour?: (id: string) => string | null } = $props();

  const PAGE = 10;
  const moves = $derived(habits.movesOf(goal.id));
  const progress = $derived(habits.progressOf(goal));
  const status = $derived(habits.statusOf(goal));
  const feeding = $derived(habits.habitsOfGoal(goal.id));
  const closed = $derived(status === 'achieved' || status === 'dropped');
  const closedDate = $derived(closedOn(goal));
  const today = $derived(habits.today);
  const startAhead = $derived(!!goal.starts_on && goal.starts_on > today);
  const inverted = $derived(
    !closed && !!goal.starts_on && !!goal.ends_on && goal.ends_on < goal.starts_on,
  );
  const ended = $derived(!closed && !!goal.ends_on && goal.ends_on < today && !inverted);
  const reached = $derived(!closed && progress.reached);
  const first = $derived(
    goal.starts_on ??
      habits.links
        .filter((l) => l.goal_id === goal.id)
        .map((l) => l.linked_on)
        .sort()[0] ??
      today,
  );
  const names = $derived(feeding.map((h) => h.name));
  const rule = $derived(
    closed
      ? closedText(goal, closedDate, progress.count, goal.target)
      : ruleText(goal, names, today),
  );
  const facts = $derived(goalFacts(goal, progress.count, today, first));
  const pace = $derived(paceNeeded(goal, progress.count, today));

  const weeks = $derived(ticksPerWeek(moves, today, habits.weekStart));
  const cells = $derived(
    weekCells(
      goal,
      new Set(moves.map((m) => m.week).filter((w): w is string => !!w)),
      first,
      today,
      habits.weekStart,
    ).map((c) => (closed ? (c === 'now' ? 'open' : c === 'nowhit' ? 'hit' : c) : c)),
  );
  const chartMax = $derived(Math.max(4, pace ?? 0, ...weeks.map((w) => w.count)));

  let more = $state(PAGE);
  $effect(() => {
    void goal.id;
    more = PAGE;
  });
  const log = $derived([...moves].reverse());
  const weekdayShort = (d: string) =>
    fromLocalDate(d).toLocaleDateString('en-GB', { weekday: 'short' });
  const habitName = (id: string) => habits.habit(id)?.name ?? '';
  const weekOf = (id: string) =>
    weeklyProgress(habits.schedulesOf(id), habits.checkins, id, today, habits.weekStart, today);
  const fedFigure = (id: string) => {
    if (inverted) return 'Not counting';
    const full = weekOf(id);
    if (goal.type !== 'consistency') return `${full.done} of ${full.target}`;
    const f = goalWeekFigure(
      goal,
      habits.links,
      { id, versions: habits.schedulesOf(id), events: habits.checkins },
      weekStartOf(today, habits.weekStart),
      { today, weekStart: habits.weekStart },
    );
    if (!f || (!f.partFrom && !f.partTo)) return `${full.done} of ${full.target}`;
    if (f.target === 0) return f.endCut ? 'No due day before it ends' : 'Counts from next week';
    return `${f.done} of ${f.target}${f.partFrom ? ` · from ${weekdayShort(f.partFrom)}` : ''}${
      f.partTo ? ` · to ${weekdayShort(f.partTo)}` : ''
    }`;
  };
  const emptyMoved = $derived(
    goal.type === 'total'
      ? `Each tick of ${names.length > 0 && names.length <= 2 ? names.join(' or ') : 'any habit that feeds it'} adds 1.`
      : names.length === 1
        ? `A week counts once ${names[0]} hits ${weekOf(feeding[0]!.id).target} of ${weekOf(feeding[0]!.id).target}.`
        : 'A week counts once a habit that feeds it hits its weekly target.',
  );

  type Action = 'achieve' | 'drop' | 'reopen' | 'delete';
  let failure = $state<{ action: Action; kind: 'full' | 'other' } | null>(null);
  $effect(() => {
    void goal.id;
    failure = null;
  });

  const FAIL: Record<Action, { other: string; full: string }> = {
    achieve: {
      other:
        'This goal couldn’t be marked achieved on this device. Tap Mark achieved to try again.',
      full: 'This goal wasn’t marked achieved: this device is out of storage. Free up some space, then try again.',
    },
    drop: {
      other: 'This goal couldn’t be dropped on this device. Tap Drop this goal to try again.',
      full: 'This goal wasn’t dropped: this device is out of storage. Free up some space, then try again.',
    },
    reopen: {
      other: 'This goal couldn’t be reopened on this device. Tap Reopen goal to try again.',
      full: 'This goal wasn’t reopened: this device is out of storage. Free up some space, then try again.',
    },
    delete: {
      other: 'This goal couldn’t be deleted on this device. Tap Delete goal to try again.',
      full: 'This goal wasn’t deleted: this device is out of storage. Free up some space, then try again.',
    },
  };
  const failFor = (a: Action) => (failure?.action === a ? FAIL[a][failure.kind] : null);

  const focusTitle = async () => {
    await tick();
    document.querySelector<HTMLElement>('h1')?.focus();
  };

  async function setStatus(next: 'achieved' | 'dropped') {
    const action: Action = next === 'achieved' ? 'achieve' : 'drop';
    const name = goal.name;
    const id = goal.id;
    failure = null;
    try {
      await habits.setGoalStatus(id, next);
    } catch (e) {
      failure = { action, kind: failureKind(e) };
      return;
    }
    const word = next === 'achieved' ? 'achieved' : 'dropped';
    ui.showToast(
      `${name} ${word}`,
      `Find it under ${next === 'achieved' ? 'Achieved' : 'Dropped'}`,
      () => {
        void habits.setGoalStatus(id, 'in_progress').catch((e: unknown) => {
          ui.showError(
            `${name} is still ${word}`,
            failureKind(e) === 'full'
              ? 'This device is out of storage. Free up some space, then tap Reopen goal.'
              : 'That change wasn’t saved on this device. Tap Reopen goal to try again.',
          );
        });
      },
    );
    await focusTitle();
  }

  async function reopen() {
    failure = null;
    try {
      await habits.setGoalStatus(goal.id, 'in_progress');
    } catch (e) {
      failure = { action: 'reopen', kind: failureKind(e) };
      return;
    }
    ui.showToast(`${goal.name} reopened`, 'Back under Active');
    await focusTitle();
  }

  async function remove() {
    const name = goal.name;
    const id = goal.id;
    const next = pane ? (neighbour?.(id) ?? null) : null;
    failure = null;
    try {
      await habits.deleteGoal(id);
    } catch (e) {
      failure = { action: 'delete', kind: failureKind(e) };
      return;
    }
    ui.showToast(`${name} deleted`, 'Restore it from Recently deleted within 30 days', () => {
      habits
        .restoreGoal(id)
        .then(() => {
          if (pane) router.go(`/goals/${id}`);
        })
        .catch(() => {
          ui.showError(`${name} is still deleted`, 'That change wasn’t saved on this device.', {
            label: 'Recently deleted',
            to: '/settings/deleted',
          });
        });
    });
    ui.goalsFilter = 'dropped';
    router.go(next ? `/goals/${next}` : '/goals');
    if (!pane) return;
    await tick();
    await new Promise((r) => requestAnimationFrame(r));
    const target = next
      ? document.querySelector<HTMLElement>(`a.goal-card[href="/goals/${next}"]`)
      : document.querySelector<HTMLElement>(
          '.segmented[aria-label="Show goals"] button:last-child',
        );
    target?.focus();
  }

  function linkHabits(e: MouseEvent) {
    ui.linkGoal = goal.id;
    ui.linkHabit = null;
    ui.toggle('link', e.currentTarget as HTMLElement);
  }
</script>

{#snippet bannerFor(a: Action)}
  {@const text = failFor(a)}
  {#if text}<AlertBanner icon="alert" {text} />{/if}
{/snippet}

{#snippet actions()}
  {#if closed}
    {@render bannerFor('reopen')}
    {#if status === 'dropped'}{@render bannerFor('delete')}{/if}
    <div class="gd-actions" class:inline={pane}>
      <button type="button" class="btn btn-secondary" onclick={reopen}>
        <Icon name="repeat" size={18} /><span>Reopen goal</span>
      </button>
      {#if pane && status === 'dropped'}
        <button type="button" class="btn-text" onclick={remove}>Delete goal</button>
      {/if}
    </div>
    {#if !pane && status === 'dropped'}
      <div>
        <button type="button" class="btn-text" onclick={remove}>Delete goal</button>
      </div>
    {/if}
  {:else}
    {@render bannerFor('achieve')}
    {@render bannerFor('drop')}
    {#if pane || !inverted || (status !== 'not_started' && !reached)}
      <div class="gd-actions" class:inline={pane}>
        {#if !inverted}
          <a
            class="btn btn-secondary"
            href={`/goals/${goal.id}/edit`}
            onclick={(e) => router.click(e, `/goals/${goal.id}/edit`)}
          >
            <Icon name="pen" size={18} /><span>Edit goal</span>
          </a>
        {/if}
        {#if status !== 'not_started' && !reached}
          <button type="button" class="btn btn-secondary" onclick={() => setStatus('achieved')}>
            <Icon name="tick" size={18} /><span>Mark achieved</span>
          </button>
        {/if}
        {#if pane}
          <button type="button" class="btn-text" onclick={() => setStatus('dropped')}>
            Drop this goal
          </button>
        {/if}
      </div>
    {/if}
    {#if !pane}
      <div>
        <button type="button" class="btn-text" onclick={() => setStatus('dropped')}>
          Drop this goal
        </button>
      </div>
    {/if}
  {/if}
{/snippet}

{#snippet fedBy()}
  <div class="gd-block">
    <div class="section-head"><span class="label">Fed by</span></div>
    {#each feeding as h (h.id)}
      {@const figure = fedFigure(h.id)}
      <a
        class="habit-link"
        href={`/habits/${h.id}`}
        onclick={(e) => router.click(e, `/habits/${h.id}`)}
      >
        <span class="habit-link-text">
          <span class="habit-link-name">{h.name}</span>
          <span class="habit-link-sub">{habitSub(h, habits.schedulesOf(h.id), today)}</span>
        </span>
        <span class="num habit-link-right" class:long={!/^\d+ of \d+/.test(figure)}>
          {figure}
        </span>
        <Icon name="chevron-right" stroke={2} />
      </a>
    {:else}
      {#if closed}
        <div class="empty-note">
          <span class="empty-note-title">No habits fed this.</span>
          <span class="empty-note-line">Reopen the goal to link one.</span>
        </div>
      {:else}
        <div class="empty-note">
          <span class="empty-note-title">No habits feed this yet.</span>
          <span class="empty-note-line">
            {inverted
              ? 'Link one now; its ticks count once the dates are fixed.'
              : 'Link one and its ticks start counting from today.'}
          </span>
        </div>
        <div>
          <button type="button" class="btn-text" onclick={linkHabits}>Link a habit</button>
        </div>
      {/if}
    {/each}
  </div>
{/snippet}

<section class="goal-detail" class:pane aria-label={pane ? goal.name : undefined}>
  {#if pane}
    <div class="gd-pane-head">
      <div class="gd-pane-title">
        <div class="gd-tagline">
          <StatusTag {status} />
          <AreaTag id={goal.area_id} />
          <span class="num gd-type">{goalMeta(goal, today)}</span>
        </div>
        <h2 class="display pane-title">{goal.name}</h2>
      </div>
      <HelpButton />
    </div>
    <div class="gd-actions-top">{@render actions()}</div>
  {/if}
  <span class="small muted">{rule}</span>

  <div class="gd-count">
    <div class="gd-big">
      <span class="num big">{progress.count}</span>
      <span class="num of">/ {goal.target} {unitText(goal, goal.target)}</span>
    </div>
    <GoalBar pct={progress.pct} tall={8} />
    {#if reached}
      <div class="banner">
        <Icon name="tick" />
        <span>{reachedText(goal)}</span>
        <button type="button" onclick={() => setStatus('achieved')}>Mark achieved</button>
      </div>
    {:else if inverted}
      <div class="banner">
        <Icon name="calendar" />
        <span>
          This goal ends before it starts, so nothing counts towards it. Fix the dates to start
          counting.
        </span>
        <a
          class="banner-action"
          href={`/goals/${goal.id}/edit`}
          onclick={(e) => router.click(e, `/goals/${goal.id}/edit`)}
        >
          Edit goal
        </a>
      </div>
    {:else if !closed}
      <div class="num gd-facts">
        {#each facts as [name, value] (name)}
          <div><span>{name}</span><b>{value}</b></div>
        {/each}
      </div>
    {/if}
    {#if ended && !reached}
      <div class="banner plain">
        <Icon name="calendar" />
        <span>
          The end date has passed. Mark it achieved or drop it, or move the end date in Edit goal.
        </span>
      </div>
    {/if}
    {#if startAhead && !closed && !inverted}
      <span class="empty-note">
        <span class="empty-note-title">
          Nothing counts before {shortDate(fromLocalDate(goal.starts_on!))}.
        </span>
        <span class="empty-note-line">Ticks of its habits start counting that day.</span>
      </span>
    {/if}
  </div>

  {#if !pane && (closed || inverted)}{@render actions()}{/if}

  {#if pane}{@render fedBy()}{/if}

  <div class="gd-cols">
    {#if goal.type === 'total' && moves.length > 0}
      <div class="gd-block">
        <div class="section-head">
          <span class="label">Per week</span>
          {#if pace !== null && !closed}
            <span class="label muted num">pace {pace} a week</span>
          {/if}
        </div>
        <div
          class="week-chart"
          role="img"
          aria-label={`Ticks per week, last 8 weeks: ${weeks.map((w) => w.count).join(', ')}.${pace !== null && !closed ? ` Pace needed ${pace} a week.` : ''}`}
        >
          <div class="wc-bars" style:--n={weeks.length}>
            {#if pace !== null && !closed}
              <span class="wc-target" aria-hidden="true" style:bottom="{(pace / chartMax) * 96}px"
              ></span>
            {/if}
            {#each weeks as w, i (w.week)}
              <i class:now={i === weeks.length - 1} style:height="{(w.count / chartMax) * 96}px"
              ></i>
            {/each}
          </div>
          <div class="wc-labels num" style:--n={weeks.length} aria-hidden="true">
            {#each weeks as w, i (w.week)}
              <span
                class:first={i === 0}
                class:pen={i === weeks.length - 2}
                class:last={i === weeks.length - 1}
              >
                {i === weeks.length - 1 ? 'This' : i % 2 === 0 ? dayMonth(w.week) : ''}
              </span>
            {/each}
          </div>
        </div>
      </div>
    {:else if goal.type === 'consistency' && !startAhead}
      <div class="gd-block">
        <div class="section-head">
          <span class="label">Weeks</span>
          <span class="label muted num">
            since {dayMonth(weekStartOf(first, habits.weekStart))}
          </span>
        </div>
        <div class="week-grid" role="img" aria-label={weeksLabel(cells, goal.target)}>
          {#each cells as c, i (i)}<span class={c}></span>{/each}
        </div>
        <div class="num week-legend" aria-hidden="true">
          <span><i class="hit"></i>Counted</span>
          <span><i class="open"></i>Not counted</span>
          {#if !closed}<span><i class="now"></i>This week</span>{/if}
          <span><i class="ahead"></i>Ahead</span>
        </div>
      </div>
    {/if}

    {#if !pane}{@render fedBy()}{/if}

    {#if (feeding.length > 0 || closed) && !startAhead}
      <div class="gd-block">
        <div class="section-head">
          <span class="label">What moved it</span>
          {#if log.length}<span class="label muted">latest first</span>{/if}
        </div>
        {#each log.slice(0, more) as m (m.date + m.habit_id)}
          <div class="num moved-row">
            <span class="muted">
              {goal.type === 'consistency' && m.week
                ? `w/c ${dayMonth(m.week)}`
                : shortDate(fromLocalDate(m.date))}
            </span>
            <span>
              {habitName(m.habit_id)}{goal.type === 'consistency' && m.weekDone !== null
                ? ` · ${m.weekDone} of ${m.weekTarget}`
                : ''}{m.partFrom ? ` · from ${weekdayShort(m.partFrom)}` : ''}{m.partTo
                ? ` · to ${weekdayShort(m.partTo)}`
                : ''}{m.loggedOn ? ` · logged ${weekdayShort(m.loggedOn)}` : ''}
            </span>
            <b>+1 → {m.total}</b>
          </div>
        {:else}
          <div class="empty-note">
            {#if closed}
              <span class="empty-note-title">Nothing moved it.</span>
              <span class="empty-note-line">It was {status} before anything counted.</span>
            {:else}
              <span class="empty-note-title">Nothing has moved it yet.</span>
              <span class="empty-note-line">{emptyMoved}</span>
            {/if}
          </div>
        {/each}
        {#if log.length > more}
          <div>
            <button type="button" class="btn-text" onclick={() => (more += PAGE)}>
              Show {PAGE} more
            </button>
          </div>
        {/if}
      </div>
    {/if}
  </div>

  {#if !pane && !closed && !inverted}{@render actions()}{/if}
</section>
