<script lang="ts">
  import AppShell from '../components/AppShell.svelte';
  import Icon from '../components/Icon.svelte';
  import { addDays } from '../core';
  import { openWeekOf } from '../core/results';
  import { fromLocalDate, isoWeek } from '../lib/dates';
  import { habits } from '../lib/habits.svelte';
  import { reminders } from '../lib/reminders.svelte';
  import { router } from '../lib/router.svelte';

  $effect(() => {
    if (habits.ready) void reminders.use();
  });
  const remindersValue = $derived(
    !reminders.loaded ? '' : reminders.onCount > 0 ? `${reminders.onCount} on` : 'Off',
  );

  // The week Results opens on, numbered by the ISO week of its middle day.
  const week = $derived(
    habits.ready
      ? `Week ${isoWeek(fromLocalDate(addDays(openWeekOf(habits.today, habits.weekStart), 3)))}`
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
      </div>
    </div>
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
