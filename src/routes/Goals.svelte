<script lang="ts">
  import AppShell from '../components/AppShell.svelte';
  import GoalBar from '../components/GoalBar.svelte';
  import GoalDetail from '../components/GoalDetail.svelte';
  import HelpButton from '../components/HelpButton.svelte';
  import Icon from '../components/Icon.svelte';
  import StatusTag from '../components/StatusTag.svelte';
  import { compareGoals, isActive, type Goal } from '../core';
  import { goalMeta, listCount, unitText } from '../lib/goal-text';
  import { habits } from '../lib/habits.svelte';
  import { router } from '../lib/router.svelte';
  import { ui } from '../lib/ui.svelte';

  type Filter = 'active' | 'achieved' | 'dropped';
  const FILTERS: { key: Filter; label: string }[] = [
    { key: 'active', label: 'Active' },
    { key: 'achieved', label: 'Achieved' },
    { key: 'dropped', label: 'Dropped' },
  ];
  const filter = $derived(ui.goalsFilter);

  const ordered = $derived([...habits.goals].sort(compareGoals));
  const pick: Record<Filter, (g: Goal) => boolean> = {
    active: (g) => isActive(g),
    achieved: (g) => g.status === 'achieved',
    dropped: (g) => g.status === 'dropped',
  };
  const shown = $derived(ordered.filter(pick[filter]));
  const count = (f: Filter) => ordered.filter(pick[f]).length;

  // An empty filter leaves the pane out; a goal just dropped or achieved stays in it until another is picked.
  const selected = $derived(
    router.goalId ? habits.goal(router.goalId) : ui.laptop ? shown[0] : undefined,
  );
  const EMPTY: Record<Filter, [string, string]> = {
    active: ['No active goals.', 'Start one with +, or reopen one from Achieved or Dropped.'],
    achieved: ['Nothing achieved yet.', 'Goals you mark achieved stay here.'],
    dropped: ['Nothing dropped.', 'Goals you drop stay here, and you can reopen them.'],
  };
  // On a phone a goal has its own page; on a laptop it fills the pane beside the list.
  const detailPage = $derived(!ui.laptop && router.goalId !== null);

  const meta = (g: Goal) => goalMeta(g, habits.today);
  const bigUnit = (g: Goal) => `/ ${g.target} ${unitText(g, g.target)}`;
  const fedBy = (g: Goal) =>
    habits
      .habitsOfGoal(g.id)
      .map((h) => h.name)
      .join(', ');

  const neighbourOf = (id: string) => {
    const i = shown.findIndex((g) => g.id === id);
    return (shown[i + 1] ?? shown[i - 1])?.id ?? null;
  };

  const missing = $derived(habits.ready && router.goalId !== null && !habits.goal(router.goalId));
</script>

{#snippet add()}
  <a
    class="add-btn phone-only"
    href="/goals/new"
    aria-label="New goal"
    onclick={(e) => router.click(e, '/goals/new')}
  >
    <Icon name="plus" size={22} stroke={2.5} />
  </a>
  <a
    class="btn btn-primary btn-inline laptop-only"
    href="/goals/new"
    onclick={(e) => router.click(e, '/goals/new')}
  >
    <span>New goal</span><Icon name="plus" stroke={2.5} />
  </a>
{/snippet}

{#snippet pane()}
  {#if selected}
    <GoalDetail goal={selected} pane neighbour={neighbourOf} />
  {:else}
    <div class="aside-help"><HelpButton /></div>
  {/if}
{/snippet}

{#snippet tagLine()}
  {#if selected}
    <div class="gd-tagline">
      <StatusTag status={habits.statusOf(selected)} />
      <span class="num gd-type">{selected.type === 'total' ? 'Total' : 'Consistency'}</span>
    </div>
  {/if}
{/snippet}

{#if missing}
  <AppShell title="Goal not found" back={{ label: 'Goals', to: '/goals' }} sub bare>
    <div class="page-body" style="display: flex; flex-direction: column; gap: 16px;">
      <Icon name="flag" size={32} stroke={2} />
      <h1 class="title2" tabindex="-1">This goal isn’t here.</h1>
      <p class="body" style="font-size: 0.875rem;">
        It may have been deleted, or it belongs to another account. Deleted goals stay in Recently
        deleted for 30 days.
      </p>
      <a
        class="btn btn-primary"
        style="justify-content: center;"
        href="/goals"
        onclick={(e) => router.click(e, '/goals')}
      >
        <span>Go to Goals</span>
      </a>
      <div style="display: flex; justify-content: center;">
        <a
          class="btn-text"
          href="/settings/deleted"
          onclick={(e) => router.click(e, '/settings/deleted')}
        >
          Recently deleted
        </a>
      </div>
    </div>
  </AppShell>
{:else if detailPage && selected}
  <AppShell title={selected.name} back={{ label: 'Goals', to: '/goals' }} sub lead={tagLine}>
    <div class="page-body goal-page"><GoalDetail goal={selected} /></div>
  </AppShell>
{:else if habits.ready}
  <AppShell
    title="Goals"
    action={ordered.length ? add : undefined}
    aside={ordered.length ? pane : undefined}
    split={ordered.length > 0}
    wide={ordered.length === 0}
  >
    {#if ordered.length === 0}
      <div class="page-body" style="display: flex; flex-direction: column; gap: 16px;">
        <div class="empty">
          <span class="label muted">No goals yet</span>
          <h2 class="title2">A goal gives your habits somewhere to go.</h2>
          <p class="body">
            Pick something with a finish line, like “Exercise 48 times by the end of February”. Link
            habits to it and every tick moves it.
          </p>
        </div>
        <a class="btn btn-primary" href="/goals/new" onclick={(e) => router.click(e, '/goals/new')}>
          <span>Create a goal</span><Icon name="plus" stroke={2.5} />
        </a>
      </div>
    {:else}
      <div class="segmented compact stack-wide" role="group" aria-label="Show goals">
        {#each FILTERS as f (f.key)}
          <button
            type="button"
            aria-pressed={filter === f.key}
            onclick={() => (ui.goalsFilter = f.key)}
          >
            {f.label} · {count(f.key)}
          </button>
        {/each}
      </div>
      {#if shown.length === 0}
        <div class="empty-note">
          <span class="empty-note-title">{EMPTY[filter][0]}</span>
          <span class="empty-note-line">{EMPTY[filter][1]}</span>
        </div>
      {/if}
      <div class="goal-list">
        {#each shown as g (g.id)}
          {@const p = habits.progressOf(g)}
          {@const fed = fedBy(g)}
          <a
            class="goal-card"
            class:current={ui.laptop && selected?.id === g.id}
            aria-current={ui.laptop && selected?.id === g.id ? 'true' : undefined}
            href={`/goals/${g.id}`}
            onclick={(e) => router.click(e, `/goals/${g.id}`)}
          >
            <div class="gc-phone">
              <div class="gc-top">
                <span class="gc-name">{g.name}</span>
                <StatusTag status={habits.statusOf(g)} />
              </div>
              <span class="num gc-meta">{meta(g)}</span>
              <div class="gc-count">
                <span class="num gc-big">{p.count}</span><span class="num gc-of">{bigUnit(g)}</span>
              </div>
              <GoalBar pct={p.pct} tall={4} />
              {#if fed}
                <span class="gc-fed">Fed by {fed}</span>
              {:else if isActive(g)}
                <span class="gc-fed none">
                  <Icon name="link" size={14} stroke={2} />No habits feed this yet ·
                  <span class="gc-link">Link a habit</span>
                </span>
              {:else}
                <span class="gc-fed none">No habits fed this</span>
              {/if}
            </div>
            <div class="gc-lap">
              <div class="gc-top">
                <span class="gc-name">{g.name}</span>
                <span class="num gc-small">{listCount(g, p.count, habits.statusOf(g))}</span>
              </div>
              <GoalBar pct={p.pct} />
            </div>
          </a>
        {/each}
      </div>
    {/if}
  </AppShell>
{/if}
