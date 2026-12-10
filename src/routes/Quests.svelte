<script lang="ts">
  import AppShell from '../components/AppShell.svelte';
  import DataError from '../components/DataError.svelte';
  import QuestCard from '../components/QuestCard.svelte';
  import { prevWeek, weekLength, weekStartOf } from '../core';
  import { loadProgress, type ProgressData } from '../db/progress';
  import { habits } from '../lib/habits.svelte';
  import { questsFor } from '../lib/progress';
  import { questKicker, questWeekLabel } from '../lib/progress-text';
  import { questPage } from '../lib/quest-view';
  import { router } from '../lib/router.svelte';
  import { status } from '../lib/status.svelte';

  let data = $state.raw<ProgressData | null>(null);
  let failed = $state(false);

  $effect(() => {
    // A pull or a tap replaces what the log holds: read it again.
    void habits.xpData;
    void habits.checkins;
    void habits.today;
    void habits.settings.game;
    if (!habits.ready || !habits.settings.game) return;
    let live = true;
    habits
      .enqueue((db, ctx) =>
        loadProgress(db, ctx.userId).then(
          (d) => ({ d }),
          () => ({ d: null }),
        ),
      )
      .then((r) => {
        if (!live || !r) return;
        failed = r.d === null;
        if (r.d) data = r.d;
      });
    return () => (live = false);
  });

  const week = $derived(weekStartOf(habits.today, habits.weekStart));
  const page = $derived(
    data
      ? questPage({
          today: habits.today,
          week,
          quests: (w) => questsFor(data!, w, habits.today),
          finished: data.finished,
          firstHabitDay: habits.firstHabitDay,
          weekStart: habits.weekStart,
        })
      : null,
  );
  const kicker = $derived(
    habits.ready ? questKicker(week, weekLength(week, habits.weekStart)) : '',
  );
</script>

{#if failed}
  <DataError />
{:else}
  <AppShell
    title="This week’s quests"
    back={{ label: 'More', to: '/more' }}
    label={kicker}
    phoneBack
    sub
    wide
  >
    <div class="page-body list-column" style="display: flex; flex-direction: column; gap: 16px;">
      {#if !habits.ready}
        <span></span>
      {:else if !habits.settings.game}
        <div class="empty">
          <p class="body">Quests show when the game is on.</p>
          <a class="btn-text" href="/settings" onclick={(e) => router.click(e, '/settings')}>
            Game settings
          </a>
        </div>
      {:else if !page}
        {#if habits.habits.length === 0 && !habits.synced && status.online}
          <div class="empty"><h2 class="title2">Getting your habits…</h2></div>
        {/if}
      {:else}
        <p class="body" style="margin: 0;">
          Optional. Picked from your own habits at the start of each week. Skipping one costs
          nothing.
        </p>
        {#if page.empty === 'first'}
          <p class="body" style="margin: 0;">Your first quests come on {page.firstDay}.</p>
        {:else if page.empty === 'none'}
          <div class="empty">
            <p class="body">
              No quests this week. They’re picked from your habits: add a habit and they’ll come
              next week.
            </p>
            <a
              class="btn btn-secondary"
              href="/habits/new"
              onclick={(e) => router.click(e, '/habits/new')}
            >
              <span>Add a habit</span>
            </a>
          </div>
        {:else}
          <div class="quest-list wide">
            {#each page.cards as view (view.quest.ref)}<QuestCard {view} />{/each}
          </div>
        {/if}
        {#each page.earlier as e, n (e.week)}
          <div class="row-box">
            <div class="section-head">
              <span class="label">
                {n === 0 && e.week === prevWeek(week, habits.weekStart)
                  ? 'Last week'
                  : questWeekLabel(e.week, weekLength(e.week, habits.weekStart))}
              </span>
            </div>
            {#each e.cards as v (v.quest.ref)}
              {@const right = v.done
                ? `Done · +${v.xp} XP`
                : `${v.quest.parts.filter((p) => p.done >= p.of).length} of ${v.quest.parts.length} parts`}
              <div class="list-row">
                <span class="row-main">
                  <span class="row-title">{v.title}</span>
                  <span class="row-sub"><span class="row-inline">{right}</span></span>
                </span>
                <span class="row-right num">{right}</span>
              </div>
            {/each}
          </div>
        {/each}
      {/if}
    </div>
  </AppShell>
{/if}
