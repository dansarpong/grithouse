<script lang="ts">
  import AppShell from '../components/AppShell.svelte';
  import { addDays } from '../core/habits';
  import { MAX_DROPPED_STARTS } from '../core/prefs';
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
  const pendingFrom = $derived(list.find(([from]) => from > habits.today)?.[0] ?? null);
  const cancelling = $derived(pending !== null && chosen === inForce);
  const showingPending = $derived(pending !== null && chosen === pending);
  const same = $derived(!cancelling && (chosen === stored || change === null));

  const dayDate = (date: string) =>
    fromLocalDate(date)
      .toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
      .replace(',', '');

  const dayMonth = (date: string) =>
    fromLocalDate(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });

  /** The days between the end of this week and the first new week, as one short week on their own. */
  function gapText(c: NonNullable<typeof change>): string {
    const first = addDays(c.endsOn, 1);
    const last = addDays(c.from, -1);
    const lead = `This week ends as usual, on ${weekdayName(c.endsOn)}. `;
    if (c.gap === 1)
      return `${lead}${dayDate(first)} is a one-day week on its own. Past weeks don’t change.`;
    const a = fromLocalDate(first);
    const b = fromLocalDate(last);
    const head =
      a.getMonth() === b.getMonth() ? `${weekdayName(first)} ${a.getDate()}` : dayDate(first);
    return `${lead}${head} to ${dayDate(last)} is a short week on its own. Past weeks don’t change.`;
  }

  /** The pending list is remembered when it is cancelled or replaced: the short week it made still pays its XP. */
  const withDropped = () =>
    pending === null
      ? {}
      : {
          week_starts_dropped: [...habits.prefs.weekStartsDropped, list]
            .filter(
              (l, i, all) => all.findIndex((o) => JSON.stringify(o) === JSON.stringify(l)) === i,
            )
            .slice(-MAX_DROPPED_STARTS)
            .map((l) => l.map((e) => [...e])),
        };

  let saving = false;
  async function save() {
    if (saving) return;
    if (cancelling) {
      saving = true;
      const kept = list.filter(([from]) => from <= habits.today);
      const r = await savePrefs(
        { week_starts: kept.map((e) => [...e]), ...withDropped() },
        { week_start: inForce },
      );
      saving = false;
      if (r.ok) ui.showToast(`Weeks still start on ${DAY_NAMES[inForce - 1]}`, '');
      else
        ui.showError(
          'Couldn’t save.',
          r.kind === 'full'
            ? 'This device is out of storage. Free up some space, then try again.'
            : 'Try again.',
        );
      return;
    }
    if (!change || same) return;
    saving = true;
    const day = chosen;
    const r = await savePrefs(
      { week_starts: change.list.map((e) => [...e]), ...withDropped() },
      { week_start: day },
    );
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
    {#if cancelling && pending !== null && pendingFrom}
      <div class="week-box">
        <span class="week-box-title">Weeks keep starting on {DAY_NAMES[inForce - 1]}</span>
        <span class="week-box-text">
          The change to {DAY_NAMES[pending - 1]} from {dayMonth(pendingFrom)} is cancelled.
        </span>
      </div>
    {:else if change && (!same || showingPending)}
      <div class="week-box">
        <span class="week-box-title">From {dayDate(change.from)}</span>
        {#if change.short}
          <span class="week-box-text">
            This week ends early, on {weekdayName(change.endsOn)}, and counts as a short week. Past
            weeks don’t change.
          </span>
        {:else if change.gap > 0}
          <span class="week-box-text">{gapText(change)}</span>
        {/if}
      </div>
    {/if}
    {#if !showingPending && (cancelling || !same)}
      <button
        type="button"
        class="btn btn-primary week-start-btn"
        style="justify-content: center;"
        onclick={save}
      >
        {cancelling ? 'Keep weeks starting on' : 'Start weeks on'}
        {DAY_NAMES[chosen - 1]}
      </button>
    {/if}
  </div>
</AppShell>
