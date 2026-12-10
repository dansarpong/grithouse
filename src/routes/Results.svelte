<script lang="ts">
  import AppShell from '../components/AppShell.svelte';
  import Icon from '../components/Icon.svelte';
  import ResultsGame from '../components/ResultsGame.svelte';
  import { dayTotal, weekDates, weekEnd, weeksFrom } from '../core';
  import { openWeekOf, resultsRange, weekResults, weeksAgo } from '../core/results';
  import { loadWeekData, type WeekData } from '../db/results';
  import { weekdayName, weekLabel } from '../lib/dates';
  import { resultsCoveredLine } from '../lib/freeze-text';
  import { typedShift } from '../lib/goal-figure';
  import { habits } from '../lib/habits.svelte';
  import { moodWordsOf } from '../core/prefs';
  import { moodWord } from '../lib/mood';
  import { archivedOn, reviewWeek } from '../lib/results';
  import { endName, startName } from '../lib/week-text';
  import { moodNote, summaryText, weekTitle } from '../lib/results-text';
  import { router } from '../lib/router.svelte';

  const range = $derived(resultsRange(habits.firstHabitDay, habits.today, habits.weekStart));

  let picked = $state<string | null>(null);
  // The week asked for: the one Results opens on until a step picks another.
  const target = $derived(
    range ? (picked && picked >= range.first && picked <= range.last ? picked : range.last) : null,
  );

  // The week on screen. A step keeps the old one until the new one is read, then swaps title and
  // content together.
  let data = $state<(WeekData & { week: string }) | null>(null);
  // Bumped when a review lands, so the footer reads it back.
  let reload = $state(0);
  let seq = 0;
  $effect(() => {
    const w = target;
    void reload;
    // A pull or any other write replaces the store's data: read the week again.
    void habits.xpData;
    void habits.checkins;
    if (!habits.ready || w === null) return;
    const mine = ++seq;
    void habits
      .enqueue((db) => loadWeekData(db, w))
      .then((d) => {
        if (d && mine === seq) data = { ...d, week: w };
      });
  });

  // Opening Results records the review of the week it opens on (once per week, whoever opens it).
  let reviewTried = false;
  $effect(() => {
    const w = habits.resultsWeek;
    if (!habits.ready || w === null || reviewTried) return;
    reviewTried = true;
    if (habits.xpData.reviews.includes(w)) return;
    void reviewWeek(w).then(() => reload++);
  });

  const shown = $derived(range ? (data?.week ?? target) : null);
  const res = $derived(
    data && range
      ? weekResults({
          week: data.week,
          weekStart: habits.weekStart,
          today: habits.today,
          habits: habits.habits.map((h) => ({
            id: h.id,
            name: h.name,
            color: h.color,
            archived: h.archived,
            archivedOn: archivedOn(h),
          })),
          schedulesOf: (id) => habits.schedulesOf(id),
          checkins: habits.asTicks(data.checkins),
          links: habits.links,
          goals: habits.goals,
          movesOf: (id) => habits.movesOf(id),
          shiftOf: (id, from, last) => {
            const g = habits.goal(id);
            return g
              ? typedShift(g, habits.typed[id], from, last, (hid) => habits.habit(hid)?.name)
              : null;
          },
          moods: data.moods,
        })
      : null,
  );
  const covered = $derived(
    res
      ? weekDates(res.week, habits.weekStart).filter(
          (d) => d <= habits.today && habits.freeze.covered.has(d),
        )
      : [],
  );
  /** An amount habit's total for the week on screen: "38 glasses this week". */
  const amountLine = (id: string): string | null => {
    const h = habits.habit(id);
    if (!res || !data || h?.kind !== 'quantity') return null;
    const total = weekDates(res.week, habits.weekStart).reduce(
      (n, d) => n + (d <= habits.today ? dayTotal(data!.checkins, id, d) : 0),
      0,
    );
    return `${total.toLocaleString('en')} ${h.unit} this week`;
  };
  const sum = $derived(res && res.rows.length ? summaryText(res) : null);
  const bigCount = $derived(
    res
      ? res.linked > 0
        ? [res.linkedHit, res.linked]
        : [res.rows.filter((r) => r.hit).length, res.rows.length]
      : [0, 0],
  );

  const reviewLine = $derived(
    data?.reviewedOn
      ? `Reviewed on ${weekdayName(data.reviewedOn)}${habits.settings.game ? ' · +25 XP' : ''}`
      : '',
  );

  const atFirst = $derived(!range || shown === range.first);
  const atLast = $derived(!range || shown === range.last);
  const step = (n: number) => {
    if (!range || !target) return;
    const next = weeksFrom(target, n, habits.weekStart);
    if (next < range.first || next > range.last) return;
    picked = next;
  };
  const moodName = (date: string, mood: number | null) =>
    `${weekdayName(date)}: ${mood === null ? 'no mood logged' : `${moodWord(mood, moodWordsOf(habits.prefs))}, ${mood}`}`;
  const goHome = (e: MouseEvent) => {
    e.preventDefault();
    router.go('/');
  };
  // The week Results would open on: the label of the empty screen.
  const emptyLabel = $derived(
    habits.ready
      ? weekLabel(
          openWeekOf(habits.today, habits.weekStart),
          weekEnd(openWeekOf(habits.today, habits.weekStart), habits.weekStart),
          habits.today,
        )
      : '',
  );
</script>

{#snippet nav()}
  <div class="res-nav">
    <button
      type="button"
      aria-label="Previous week"
      aria-disabled={atFirst}
      onclick={() => step(-1)}
    >
      <Icon name="back" size={20} />
    </button>
    <button type="button" aria-label="Next week" aria-disabled={atLast} onclick={() => step(1)}>
      <Icon name="chevron-right" size={20} />
    </button>
  </div>
{/snippet}

{#snippet table(rows: NonNullable<typeof res>['rows'])}
  <div class="res-table-box">
    <div class="res-table" role="table" aria-label="Habits">
      <div class="res-row head" role="row">
        <span class="label" role="columnheader">Habit</span>
        <span class="label r" role="columnheader">Days</span>
        <span class="label r" role="columnheader">Target</span>
      </div>
      {#each rows as r (r.id)}
        <div class="res-row" role="row">
          <div class="res-name" role="cell">
            <i aria-hidden="true" style="background: var(--gh-habit-{r.color});"></i>
            <div>
              <b>{r.name}</b>
              <span>{r.goal ? `→ ${r.goal}` : 'Not linked to a goal'}</span>
              {#if amountLine(r.id)}<span class="num">{amountLine(r.id)}</span>{/if}
            </div>
          </div>
          <span class="res-days num" role="cell">
            {r.days}/{r.target}<span class="res-word">&nbsp;days</span>
          </span>
          <span class="res-target" class:hit={r.hit} role="cell">
            {#if r.hit}<Icon name="tick" size={14} stroke={3} />Hit{:else}{r.target - r.days} short{/if}
          </span>
        </div>
      {/each}
      {#if rows.length === 0}
        <div class="res-none">
          <b>No habits ran that week.</b>
          <span>
            Weeks before your first habit, or when every habit was paused, have nothing to count.
          </span>
        </div>
      {/if}
    </div>
  </div>
{/snippet}

{#snippet footer()}
  <div class="res-foot-box">
    <div class="res-foot">
      <span class="res-rev">
        {#if reviewLine}<Icon name="star" size={18} /><span>{reviewLine}</span>{/if}
      </span>
      <a href="/settings" onclick={(e) => router.click(e, '/settings')}>Export</a>
    </div>
  </div>
{/snippet}

{#snippet moodBlock(r: NonNullable<typeof res>)}
  <div class="res-mood">
    <div class="section-head">
      <span class="label">Mood</span>
      <span class="label muted num">{r.moodDays} of 7 days</span>
    </div>
    <div class="res-cells">
      {#each r.mood as m (m.date)}
        <div class="res-cell">
          <span
            class="sq num"
            class:none={m.mood === null}
            role="img"
            aria-label={moodName(m.date, m.mood)}
          >
            {m.mood ?? '–'}
          </span>
          <span class="d" aria-hidden="true">{m.letter}</span>
        </div>
      {/each}
    </div>
    <span class="res-note">{moodNote(r, moodWordsOf(habits.prefs))}</span>
  </div>
{/snippet}

<AppShell
  title={!habits.ready || !range || !shown
    ? 'Results'
    : weekTitle(weeksAgo(shown, habits.today, habits.weekStart))}
  label={!habits.ready
    ? ''
    : !range || !shown
      ? emptyLabel
      : weekLabel(shown, weekEnd(shown, habits.weekStart), habits.today)}
  action={habits.ready && range ? nav : undefined}
  wide
>
  {#if !habits.ready}
    <div class="page-body"></div>
  {:else if !range}
    <div class="page-body" style="display: flex; flex-direction: column; gap: 16px;">
      <div class="empty">
        <h2 class="title2">Nothing to count yet.</h2>
        <p class="body">
          Each week, this shows how every habit did against its weekly target, {startName(
            habits.weekStart,
            habits.today,
          )} to {endName(habits.weekStart, habits.today)}. Your first check-in starts it.
        </p>
      </div>
      <div class="skeleton-box">
        <div class="skeleton-table" aria-hidden="true">
          <div class="skeleton-row head">
            <span class="label">Habit</span><span class="label r">Days</span><span class="label r">
              Target
            </span>
          </div>
          {#each [0, 1, 2] as n (n)}
            <div class="skeleton-row"><i></i><i></i><i></i></div>
          {/each}
        </div>
      </div>
      <a class="btn btn-secondary res-today" href="/" onclick={goHome}><span>Go to Today</span></a>
    </div>
  {:else if res}
    <div class="res-body">
      <div class="res-left">
        {#if sum}
          <div class="res-sum">
            <span class="label">{sum.label}</span>
            <span class="big num">{bigCount[0]} of {bigCount[1]}</span>
            <p>{sum.sentence}</p>
          </div>
        {/if}
        {@render table(res.rows)}
        {#if covered.length}<p class="tip">{resultsCoveredLine(covered)}</p>{/if}
        <ResultsGame week={res.week} />
      </div>
      <div class="res-aside">
        {@render moodBlock(res)}
        {@render footer()}
      </div>
    </div>
  {/if}
</AppShell>
