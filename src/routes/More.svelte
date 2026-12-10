<script lang="ts">
  import AppShell from '../components/AppShell.svelte';
  import Icon from '../components/Icon.svelte';
  import { openWeekOf, weeksAgo } from '../core/results';
  import { weekTitle } from '../lib/results-text';
  import { openCount } from '../core/lists';
  import { habits } from '../lib/habits.svelte';
  import { weekStartOf } from '../core';
  import { loadProgress } from '../db/progress';
  import { achievementTiles } from '../lib/achievement-view';
  import { achievementsFor, questsFor } from '../lib/progress';
  import { questPage } from '../lib/quest-view';
  import { lists } from '../lib/lists.svelte';
  import { reminders } from '../lib/reminders.svelte';
  import { router } from '../lib/router.svelte';

  $effect(() => {
    if (habits.ready) {
      void reminders.use();
      lists.use();
    }
  });
  const remindersValue = $derived(
    !reminders.loaded ? '' : reminders.onCount > 0 ? `${reminders.onCount} on` : 'Off',
  );

  // Quests "1 of 3" and Achievements "5 of 18": read from the log when the game is on (no right text until then).
  let questValue = $state('');
  let achievementValue = $state('');
  $effect(() => {
    void habits.xpData;
    void habits.checkins;
    void habits.today;
    if (!habits.ready || !habits.settings.game) return;
    let live = true;
    void habits
      .enqueue((db, ctx) => loadProgress(db, ctx.userId))
      .then((data) => {
        if (!live || !data) return;
        const today = habits.today;
        const page = questPage({
          today,
          week: weekStartOf(today, habits.weekStart),
          quests: (w) => questsFor(data, w, today),
          finished: data.finished,
          firstHabitDay: habits.firstHabitDay,
          weekStart: habits.weekStart,
        });
        questValue = page.total ? `${page.doneCount} of ${page.total}` : '';
        const tiles = achievementTiles({
          progress: achievementsFor(data, today),
          unlocked: data.unlocked,
          habits: data.habits,
          goalName: () => null,
          tasksOn: true,
          journalOn: data.journalOn,
          today,
          fresh: new Set(),
        });
        achievementValue = `${tiles.filter((t) => t.earned).length} of ${tiles.length}`;
      })
      .catch(() => {});
    return () => (live = false);
  });

  // The week Results opens on: "This week" on its last day, otherwise "Last week".
  const week = $derived(
    habits.ready
      ? weekTitle(
          weeksAgo(openWeekOf(habits.today, habits.weekStart), habits.today, habits.weekStart),
        )
      : '',
  );
</script>

<AppShell title="More" wide>
  <div class="page-body list-column" style="display: flex; flex-direction: column; gap: 16px;">
    <div>
      <div class="section-head"><span class="label">Progress</span></div>
      <div class="row-box">
        <a class="list-row" href="/results" onclick={(e) => router.click(e, '/results')}>
          <Icon name="results" size={20} />
          <span class="row-main">
            <span class="row-title">Weekly results</span>
            <span class="row-sub"><span class="row-inline">{week}</span></span>
          </span>
          <span class="row-right num">{week}</span>
          <Icon name="chevron-right" size={18} />
        </a>
        <a class="list-row" href="/trends" onclick={(e) => router.click(e, '/trends')}>
          <Icon name="results" size={20} />
          <span class="row-main"><span class="row-title">Trends</span></span>
          <Icon name="chevron-right" size={18} />
        </a>
        {#if habits.ready && habits.settings.game}
          <a class="list-row" href="/quests" onclick={(e) => router.click(e, '/quests')}>
            <Icon name="target" size={20} />
            <span class="row-main">
              <span class="row-title">Quests</span>
              {#if questValue}
                <span class="row-sub"><span class="row-inline">{questValue}</span></span>
              {/if}
            </span>
            {#if questValue}<span class="row-right num">{questValue}</span>{/if}
            <Icon name="chevron-right" size={18} />
          </a>
          <a
            class="list-row"
            href="/achievements"
            style="border-bottom: 0;"
            onclick={(e) => router.click(e, '/achievements')}
          >
            <Icon name="trophy" size={20} />
            <span class="row-main">
              <span class="row-title">Achievements</span>
              {#if achievementValue}
                <span class="row-sub"><span class="row-inline">{achievementValue}</span></span>
              {/if}
            </span>
            {#if achievementValue}<span class="row-right num">{achievementValue}</span>{/if}
            <Icon name="chevron-right" size={18} />
          </a>
        {/if}
      </div>
    </div>
    {#if lists.settled && lists.on}
      <div>
        <div class="section-head"><span class="label">Lists</span></div>
        <div class="row-box">
          {#each [['reading', 'Reading', 'book'], ['ideas', 'Ideas', 'bulb']] as const as [kind, name, icon] (kind)}
            {@const n = String(openCount(lists.items, kind))}
            <a
              class="list-row"
              href={`/lists/${kind}`}
              style={kind === 'ideas' ? 'border-bottom: 0;' : undefined}
              onclick={(e) => router.click(e, `/lists/${kind}`)}
            >
              <Icon name={icon} size={20} />
              <span class="row-main">
                <span class="row-title">{name}</span>
                <span class="row-sub"><span class="row-inline">{n}</span></span>
              </span>
              <span class="row-right num">{n}</span>
              <Icon name="chevron-right" size={18} />
            </a>
          {/each}
        </div>
      </div>
    {/if}
    <div>
      <div class="section-head"><span class="label">Settings</span></div>
      <div class="row-box">
        <a class="list-row" href="/reminders" onclick={(e) => router.click(e, '/reminders')}>
          <Icon name="bell" size={20} />
          <span class="row-main">
            <span class="row-title">Reminders</span>
            <span class="row-sub"><span class="row-inline">{remindersValue}</span></span>
          </span>
          <span class="row-right num">{remindersValue}</span>
          <Icon name="chevron-right" size={18} />
        </a>
        <a class="list-row" href="/appearance" onclick={(e) => router.click(e, '/appearance')}>
          <Icon name="sun" size={20} />
          <span class="row-main">
            <span class="row-title">Appearance and names</span>
          </span>
          <Icon name="chevron-right" size={18} />
        </a>
        <a
          class="list-row"
          href="/today/sections"
          onclick={(e) => router.click(e, '/today/sections')}
        >
          <Icon name="tasks" size={20} />
          <span class="row-main"><span class="row-title">Today’s sections</span></span>
          <Icon name="chevron-right" size={18} />
        </a>
        <a class="list-row" href="/appearance" onclick={(e) => router.click(e, '/appearance')}>
          <Icon name="sun" size={20} />
          <span class="row-main"><span class="row-title">Appearance and names</span></span>
          <Icon name="chevron-right" size={18} />
        </a>
        <a
          class="list-row"
          href="/settings"
          style="border-bottom: 0;"
          onclick={(e) => router.click(e, '/settings')}
        >
          <Icon name="settings" size={20} />
          <span class="row-main">
            <span class="row-title">Game, data and account</span>
          </span>
          <Icon name="chevron-right" size={18} />
        </a>
      </div>
    </div>
  </div>
</AppShell>
