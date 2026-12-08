<script lang="ts">
  import AppShell from '../components/AppShell.svelte';
  import Icon from '../components/Icon.svelte';
  import { addDays, weekdayOf } from '../core';
  import { resultsRange, weekResults } from '../core/results';
  import { loadWeekData, type WeekData } from '../db/results';
  import { fromLocalDate, weekdayName, weekLabel, weekRange } from '../lib/dates';
  import { habits } from '../lib/habits.svelte';
  import { moodWord } from '../lib/mood';
  import { reviewWeek } from '../lib/results';
  import { router } from '../lib/router.svelte';

  const firstTick = $derived(
    habits.xpData.ticks.reduce<string | null>(
      (a, t) => (a === null || t.local_date < a ? t.local_date : a),
      null,
    ),
  );
  const range = $derived(resultsRange(firstTick, habits.today, habits.weekStart));

  let picked = $state<string | null>(null);
  const week = $derived(
    range ? (picked && picked >= range.first && picked <= range.last ? picked : range.last) : null,
  );

  let data = $state<(WeekData & { week: string }) | null>(null);
  // Bumped when the Sunday review lands, so the footer reads it back.
  let reload = $state(0);
  let seq = 0;
  $effect(() => {
    const w = week;
    void reload;
    if (!habits.ready || w === null) return;
    const mine = ++seq;
    void habits
      .enqueue((db) => loadWeekData(db, w))
      .then((d) => {
        if (d && mine === seq) data = { ...d, week: w };
      });
  });

  // Opening Results on a Sunday reviews the week it opens on (once per week, whoever opens it).
  let reviewTried = false;
  $effect(() => {
    if (!habits.ready || !range || reviewTried || weekdayOf(habits.today) !== 7) return;
    reviewTried = true;
    void reviewWeek(range.last).then((made) => {
      if (made) reload++;
    });
  });

  const res = $derived(
    week && data && data.week === week
      ? weekResults({
          week,
          weekStart: habits.weekStart,
          today: habits.today,
          habits: habits.habits,
          schedulesOf: (id) => habits.schedulesOf(id),
          checkins: data.checkins,
          links: habits.links,
          goals: habits.goals,
          movesOf: (id) => habits.movesOf(id),
          moods: data.moods,
        })
      : null,
  );

  const summary = (r: NonNullable<typeof res>) =>
    [
      `linked ${r.linked === 1 ? 'habit hit its' : 'habits hit their'} weekly target.`,
      ...r.shifts.map((s) => `${join(s.habits)} moved ${s.goal} from ${s.from} to ${s.to}.`),
    ].join(' ');
  const reviewXp = $derived(habits.settings.game ? ' · +25 XP' : '');
  const join = (names: string[]) =>
    names.length < 2
      ? (names[0] ?? '')
      : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

  const atFirst = $derived(!range || week === range.first);
  const atLast = $derived(!range || week === range.last);
  const step = (n: number) => {
    if (!week || (n < 0 ? atFirst : atLast)) return;
    picked = addDays(week, 7 * n);
  };
  const moodName = (date: string, mood: number | null) =>
    `${weekdayName(date)}: ${mood === null ? 'no mood logged' : `${moodWord(mood)}, ${mood}`}`;
  const goHome = (e: MouseEvent) => {
    e.preventDefault();
    router.go('/');
  };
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

{#if habits.ready && !range}
  <AppShell title="Results" label={`This week · ${weekRange(fromLocalDate(habits.today))}`}>
    <div class="page-body" style="display: flex; flex-direction: column; gap: 16px;">
      <div class="empty">
        <h2 class="title2">Nothing to count yet.</h2>
        <p class="body">
          Each week, this shows how every habit did against its weekly target, Monday to Sunday.
          Your first check-in starts it.
        </p>
      </div>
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
      <a class="btn btn-secondary" href="/" onclick={goHome}><span>Go to Today</span></a>
    </div>
  </AppShell>
{:else if week && range}
  <AppShell
    title={week === range.last ? 'Last week' : 'Results'}
    label={weekLabel(week, addDays(week, 6))}
    action={nav}
  >
    {#if res}
      <div class="page-body" style="display: flex; flex-direction: column; gap: 16px;">
        {#if res.linked > 0}
          <div class="res-sum">
            <span class="label">A goal-consistent week</span>
            <span class="big num">{res.linkedHit} of {res.linked}</span>
            <p>{summary(res)}</p>
          </div>
        {/if}
        {#if res.rows.length}
          <div class="res-table" role="table" aria-label="Habits">
            <div class="res-row head" role="row">
              <span class="label" role="columnheader">Habit</span>
              <span class="label r" role="columnheader" style="text-align: right;">Days</span>
              <span class="label r" role="columnheader" style="text-align: right;">Target</span>
            </div>
            {#each res.rows as r (r.id)}
              <div class="res-row" role="row">
                <div class="res-name" role="cell">
                  <b><i style="background: var(--gh-habit-{r.color});"></i>{r.name}</b>
                  <span>{r.goal ? `→ ${r.goal}` : 'Not linked to a goal'}</span>
                </div>
                <span class="res-days num" role="cell">{r.days}/{r.target}</span>
                <span class="res-target" class:hit={r.hit} role="cell">
                  {#if r.hit}<Icon name="tick" size={14} stroke={3} />Hit{:else}{r.target - r.days} short{/if}
                </span>
              </div>
            {/each}
          </div>
        {/if}
        <div class="res-mood">
          <div class="section-head">
            <span class="label">Mood</span>
            <span class="label muted num">{res.moodDays} of 7 days</span>
          </div>
          <div class="res-cells">
            {#each res.mood as m (m.date)}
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
          {#if res.moodAverage}<span class="res-note">Average {res.moodAverage}</span>{/if}
        </div>
        <div class="res-foot">
          {#if data?.reviewed}
            <Icon name="star" size={18} />
            <span>Reviewed on Sunday{reviewXp}</span>
          {:else}
            <span></span>
          {/if}
          <a href="/settings" onclick={(e) => router.click(e, '/settings')}>Export</a>
        </div>
      </div>
    {/if}
  </AppShell>
{:else}
  <AppShell title="Results" label=""><div class="page-body"></div></AppShell>
{/if}
