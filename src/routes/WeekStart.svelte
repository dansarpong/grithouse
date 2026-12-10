<script lang="ts">
  import AppShell from '../components/AppShell.svelte';
  import { changeWeekStart, currentStartDay } from '../core/week-change';
  import type { IsoWeekday } from '../core/types';
  import { fromLocalDate, weekdayName } from '../lib/dates';
  import { habits } from '../lib/habits.svelte';
  import { savePrefs } from '../lib/prefs-write';
  import { ui } from '../lib/ui.svelte';
  import { DAY_NAMES } from '../lib/week-text';

  const list = $derived(habits.prefs.weekStarts);
  const columnDay = $derived<IsoWeekday>(
    typeof habits.weekStart === 'number' ? habits.weekStart : 1,
  );
  const inForce = $derived(currentStartDay(list, columnDay, habits.today));
  const pending = $derived(list.find(([from]) => from > habits.today)?.[1] ?? null);
  const stored = $derived(pending ?? inForce);

  let picked = $state<IsoWeekday | null>(null);
  const chosen = $derived(picked ?? stored);
  const change = $derived(changeWeekStart(list, columnDay, habits.today, chosen));
  const same = $derived(chosen === stored || change === null);

  const dayDate = (date: string) =>
    fromLocalDate(date)
      .toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
      .replace(',', '');

  let saving = false;
  async function save() {
    if (!change || same || saving) return;
    saving = true;
    const day = chosen;
    const r = await savePrefs({ week_starts: change.list.map((e) => [...e]) }, { week_start: day });
    saving = false;
    if (r.ok) {
      ui.showToast(`Weeks now start on ${DAY_NAMES[day - 1]}`, '');
      return;
    }
    ui.showError(
      'Couldn’t save.',
      r.kind === 'full'
        ? 'This device is out of storage. Free up some space, then try again.'
        : 'Try again.',
    );
  }
</script>

<AppShell
  title="Week starts on"
  back={{ label: 'Appearance and names', to: '/appearance' }}
  sub
  wide
>
  <div class="page-body list-column" style="display: flex; flex-direction: column; gap: 16px;">
    <p class="body">Weeks, weekly targets, area scores and quests start on this day.</p>
    <div role="radiogroup" aria-label="Week starts on" class="capture-picker">
      {#each DAY_NAMES as name, i (name)}
        {@const n = (i + 1) as IsoWeekday}
        <label class="radio-row" style:font-weight={chosen === n ? 700 : 500}>
          <input
            type="radio"
            name="week-start"
            value={n}
            checked={chosen === n}
            onchange={() => (picked = n)}
          />
          {name}
        </label>
      {/each}
    </div>
    {#if change && !same}
      <div class="week-box">
        <span class="week-box-title">From {dayDate(change.from)}</span>
        {#if change.short}
          <span class="week-box-text">
            This week ends early, on {weekdayName(change.endsOn)}, and counts as a short week. Past
            weeks don’t change.
          </span>
        {/if}
      </div>
    {/if}
    <button
      type="button"
      class="btn btn-primary week-start-btn"
      style="justify-content: center;"
      aria-disabled={same}
      onclick={save}
    >
      Start weeks on {DAY_NAMES[chosen - 1]}
    </button>
  </div>
</AppShell>
