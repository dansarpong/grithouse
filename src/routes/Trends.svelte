<script lang="ts">
  import { untrack } from 'svelte';
  import AppShell from '../components/AppShell.svelte';
  import DataError from '../components/DataError.svelte';
  import TitleOnly from '../components/TitleOnly.svelte';
  import { targetOn, tickEvents } from '../core';
  import { moodWordsOf } from '../core/prefs';
  import { trendsOf, type TrendBar, type TrendRange } from '../core/trends';
  import { loadTrendsLog, type TrendsLog } from '../db/trends';
  import { archivedOn } from '../lib/archived';
  import { habits } from '../lib/habits.svelte';
  import {
    axisEnds,
    barLine,
    chartAlt,
    chartTitle,
    periodLabel,
    RANGE_LABELS,
    unitLine,
    valueOf,
    valueText,
    type ChartKind,
  } from '../lib/trends-text';
  import { ui } from '../lib/ui.svelte';

  let log = $state<TrendsLog | null>(null);
  let failed = $state(false);
  let range = $state<TrendRange>('weeks12');
  let tableOpen = $state<Partial<Record<ChartKind, boolean>>>({});
  let picked = $state<{ kind: ChartKind; index: number } | null>(null);

  $effect(() => {
    if (!habits.ready || !habits.database) return;
    void habits.xpData;
    const db = habits.database;
    let live = true;
    loadTrendsLog(db).then(
      (l) => live && (log = l),
      () => live && (failed = true),
    );
    return () => (live = false);
  });

  const result = $derived.by(() => {
    if (!log) return null;
    const schedules = habits.schedules;
    const amount = new Set(habits.habits.filter((h) => h.kind === 'quantity').map((h) => h.id));
    const ticks = tickEvents(
      (id) => amount.has(id),
      (id, date) =>
        targetOn(
          schedules.filter((s) => s.habit_id === id),
          date,
        ),
      log.checkins,
    );
    return trendsOf({
      habits: habits.habits.map((h) => ({
        id: h.id,
        schedules: schedules.filter((s) => s.habit_id === h.id),
        archivedOn: archivedOn(h),
      })),
      ticks,
      moods: log.moods,
      covered: habits.freeze.covered,
      today: habits.today,
      weekStart: habits.weekStart,
      firstDay: habits.firstHabitDay,
      range,
    });
  });

  const words = $derived(moodWordsOf(habits.prefs));
  const kinds = $derived<ChartKind[]>(
    result && !result.empty
      ? result.hasMood
        ? ['targets', 'ticks', 'mood']
        : ['targets', 'ticks']
      : [],
  );

  function height(kind: ChartKind, bars: readonly TrendBar[], b: TrendBar): number {
    const unit = result!.unit;
    const v = valueOf(kind, b, unit);
    if (v === null) return 0;
    const max =
      kind === 'mood'
        ? 5
        : kind === 'targets' && unit === 'month'
          ? 100
          : Math.max(1, ...bars.map((x) => valueOf(kind, x, unit) ?? 0));
    return Math.max(2, Math.round((v / max) * 88));
  }

  function pick(kind: ChartKind, index: number) {
    picked = picked?.kind === kind && picked.index === index ? null : { kind, index };
  }

  $effect(() => {
    void range;
    untrack(() => (picked = null));
  });
</script>

{#snippet rangeControl()}
  <div role="group" aria-label="Range" class="segmented compact stack-tabs tr-range">
    {#each RANGE_LABELS as [id, label] (id)}
      <button type="button" aria-pressed={range === id} onclick={() => (range = id)}>
        {label}
      </button>
    {/each}
  </div>
{/snippet}

{#if failed}
  <DataError />
{:else if !habits.ready || !result}
  <TitleOnly route="/trends" />
{:else}
  <AppShell
    title="Trends"
    back={{ label: 'More', to: '/more' }}
    phoneBack
    sub
    wide
    action={ui.laptop && !result.empty ? rangeControl : undefined}
  >
    <div class="page-body tr-page" style="display: flex; flex-direction: column; gap: 16px;">
      {#if result.empty}
        <p class="body">Trends start after your first full week.</p>
      {:else}
        {#if !ui.laptop}{@render rangeControl()}{/if}
        <div class="tr-grid">
          {#each kinds as kind (kind)}
            {@const bars = result.bars}
            {@const unit = result.unit}
            {@const ends = axisEnds(bars, unit)}
            {@const unitText = unitLine(kind, bars, unit, { first: words[0]!, last: words[4]! })}
            {@const table = kind === 'targets' && unit === 'week'}
            <figure class="tr-chart">
              <div class="section-head tr-head">
                <h2 class="label">{chartTitle(kind, unit)}</h2>
                {#if unitText}<span class="label muted">{unitText}</span>{/if}
              </div>
              {#if picked?.kind === kind}
                <span class="tr-line num" aria-hidden="true">
                  {barLine(kind, bars[picked.index]!, unit)}
                </span>
              {/if}
              <div role="img" aria-label={chartAlt(kind, bars, unit, range)}>
                <div
                  class="tr-bars"
                  class:dense={bars.length > 20}
                  style="grid-template-columns: repeat({bars.length}, minmax(0, 1fr));"
                >
                  {#each bars as b, i (b.first)}
                    {@const h = height(kind, bars, b)}
                    {#if valueOf(kind, b, unit) === null}
                      <!-- svelte-ignore a11y_no_static_element_interactions -->
                      <div class="tr-gap" onpointerdown={() => pick(kind, i)}></div>
                    {:else}
                      <!-- svelte-ignore a11y_no_static_element_interactions -->
                      <div
                        class="tr-bar"
                        class:current={b.current}
                        class:picked={picked?.kind === kind && picked.index === i}
                        style="height: {h}px;"
                        onpointerdown={() => pick(kind, i)}
                      ></div>
                    {/if}
                  {/each}
                </div>
              </div>
              <div class="tr-axis num" aria-hidden="true">
                <span>{ends[0]}</span><span>{ends[1]}</span>
              </div>
              {#if table}
                <button
                  type="button"
                  class="tr-toggle"
                  aria-expanded={!!tableOpen[kind]}
                  aria-controls="tr-table-{kind}"
                  onclick={() => (tableOpen = { ...tableOpen, [kind]: !tableOpen[kind] })}
                >
                  {tableOpen[kind] ? 'Hide table' : 'Show as table'}
                </button>
                {#if tableOpen[kind]}
                  <table id="tr-table-{kind}" class="tr-table">
                    <thead>
                      <tr><th scope="col">Week</th><th scope="col">Targets hit</th></tr>
                    </thead>
                    <tbody>
                      {#each [...bars].reverse() as b (b.first)}
                        <tr>
                          <th scope="row">{periodLabel(b, unit)}</th>
                          <td class="num">{valueText(kind, b, unit)}</td>
                        </tr>
                      {/each}
                    </tbody>
                  </table>
                {/if}
              {/if}
            </figure>
          {/each}
        </div>
      {/if}
    </div>
  </AppShell>
{/if}
