<script lang="ts">
  import { addDays, isActive, levelAt } from '../core';
  import { habits } from '../lib/habits.svelte';
  import { countText } from '../lib/goal-text';
  import { focusNewScreen } from '../lib/focus';
  import { fmt } from '../lib/num';
  import { stillHereGoals } from '../lib/still-here';
  import { daysBetween } from '../core';
  import { tick } from 'svelte';
  import { ui } from '../lib/ui.svelte';
  import AppShell from './AppShell.svelte';
  import Icon from './Icon.svelte';

  let { ondone }: { ondone: () => void } = $props();

  const days = $derived(habits.lastCheckin ? daysBetween(habits.lastCheckin, habits.today) : 0);
  const goals = $derived(
    stillHereGoals(habits.goals.filter(isActive), (id) =>
      habits
        .movesOf(id)
        .reduce<string | null>((m, x) => (m === null || x.date > m ? x.date : m), null),
    ),
  );
  const level = $derived(levelAt(habits.xp.total).level);
  const hasRows = $derived(goals.shown.length > 0 || habits.settings.game);

  function leave() {
    ondone();
    void tick().then(focusNewScreen);
  }

  function logMissed() {
    habits.selected = addDays(habits.today, -1);
    leave();
  }
</script>

{#snippet still()}
  {#if hasRows}
    <div class="still">
      <div class="section-head"><span class="label">Still here</span></div>
      {#each goals.shown as g (g.id)}
        <div class="still-row num">
          <span>{g.name}</span><b>{countText(g, habits.progressOf(g).count)}</b>
        </div>
      {/each}
      {#if goals.more > 0}
        <div class="still-more">{goals.more} more {goals.more === 1 ? 'goal' : 'goals'}</div>
      {/if}
      {#if habits.settings.game}
        <div class="still-row num">
          <span>Level</span><b>{level} · <span class="nw">{fmt(habits.xp.total)} XP</span></b>
        </div>
      {/if}
    </div>
  {/if}
{/snippet}

<AppShell
  title="Welcome back."
  label="{days} days since your last check-in"
  huge
  nonav
  spanTitle
  aside={ui.laptop && hasRows ? still : undefined}
>
  <div class="welcome">
    <p class="body">
      Nothing was reset. Everything you’ve logged is where you left it. This week starts fresh.
    </p>
    {#if !ui.laptop}{@render still()}{/if}
    <div class="welcome-actions">
      <button class="btn btn-primary" type="button" onclick={leave}>
        <span>Pick one habit for today</span><Icon name="arrow-right" stroke={2.5} />
      </button>
      <button class="btn btn-secondary" type="button" onclick={logMissed}>
        <Icon name="calendar" /><span>Log days I missed</span>
      </button>
      <span class="tip welcome-tip">You can log any of the last 7 days.</span>
    </div>
  </div>
</AppShell>
