<script lang="ts">
  import { onDestroy } from 'svelte';
  import AppShell from '../components/AppShell.svelte';
  import HabitRow from '../components/HabitRow.svelte';
  import Icon from '../components/Icon.svelte';
  import WeekStrip from '../components/WeekStrip.svelte';
  import {
    daysBetween,
    isDue,
    lastLoggableDay,
    weeklyProgress,
    type ScheduledHabit,
  } from '../core';
  import { dayWithMonth, fromLocalDate, longDate, shortDate, weekdayName } from '../lib/dates';
  import { habits } from '../lib/habits.svelte';
  import { router } from '../lib/router.svelte';

  const active = $derived(habits.habits.filter((h) => !h.archived));
  const scheduled = $derived<ScheduledHabit[]>(
    active.map((h) => ({ id: h.id, schedules: habits.schedulesOf(h.id) })),
  );
  const empty = $derived(habits.ready && active.length === 0);

  const day = $derived(habits.selected);
  const past = $derived(day !== habits.today);
  const rows = $derived(
    active
      .map((habit, i) => ({ habit, schedules: scheduled[i]!.schedules }))
      .filter((r) => isDue(r.schedules, day))
      .map((r) => ({
        habit: r.habit,
        done: habits.stateOf(r.habit.id, day) === 'done',
        progress: weeklyProgress(r.schedules, habits.checkins, r.habit.id, day, habits.weekStart),
      })),
  );
  const doneCount = $derived(rows.filter((r) => r.done).length);
  const ago = $derived(daysBetween(day, habits.today));

  // The weekly target "just hit" shows in signal for the length of the toast hold (4 s).
  let hitId = $state<string | null>(null);
  let hitTimer: ReturnType<typeof setTimeout> | undefined;
  onDestroy(() => clearTimeout(hitTimer));

  function toggle(id: string) {
    const row = rows.find((r) => r.habit.id === id);
    habits.toggle(id, day);
    clearTimeout(hitTimer);
    hitId = null;
    if (row && !row.done && row.progress.done + 1 >= row.progress.target) {
      hitId = id;
      hitTimer = setTimeout(() => (hitId = null), 4000);
    }
  }

  const todayDate = $derived(fromLocalDate(habits.today));
</script>

{#if empty}
  <AppShell title="Today" dateRight={shortDate(todayDate)} dateLabel={longDate(todayDate)}>
    <div class="page-body" style="display: flex; flex-direction: column; gap: 16px;">
      <div class="empty">
        <h2 class="title2">Start with one habit you already half-do.</h2>
        <p class="body">Link it to a goal you care about. Every tick then shows that goal move.</p>
      </div>
      <div class="example-row" aria-hidden="true">
        <span class="example-box"></span>
        <div class="example-body">
          <span class="row-title">Read 20 pages</span>
          <span class="when">In bed, before lights out</span>
          <span class="goal-line">
            <Icon name="arrow-right" size={12} stroke={2.5} />Read 12 books in 2027 · 0/12
          </span>
        </div>
      </div>
      <a
        class="btn btn-primary"
        href="/habits/new"
        onclick={(e) => {
          e.preventDefault();
          router.go('/habits/new');
        }}
      >
        <span>Add a habit</span><Icon name="arrow-right" stroke={2.5} />
      </a>
      <span class="tip phone-only">
        Tip: a habit with a “when” works better than one without. “After dinner” beats “sometime”.
      </span>
    </div>
    {#snippet aside()}
      <div class="section-head"><span class="label">How it works</span></div>
      <div class="how">
        <div class="how-step">
          <span class="n">01</span>
          <div>
            <b>Add a habit with a “when”</b><span class="t">“After dinner” beats “sometime”.</span>
          </div>
        </div>
        <div class="how-step">
          <span class="n">02</span>
          <div>
            <b>Link it to a goal</b><span class="t">
              A goal with a finish line: “48 workouts by March”.
            </span>
          </div>
        </div>
        <div class="how-step">
          <span class="n">03</span>
          <div>
            <b>Tick it</b><span class="t">
              Each tick shows the goal move. Missed days never reset anything.
            </span>
          </div>
        </div>
      </div>
    {/snippet}
  </AppShell>
{:else if habits.ready}
  <AppShell
    title={past ? weekdayName(day) : 'Today'}
    label={past ? `${ago} ${ago === 1 ? 'day' : 'days'} ago` : longDate(todayDate)}
    status={rows.length ? `${doneCount} of ${rows.length} done` : ''}
    compact={past}
  >
    <div class="strip-wrap"><WeekStrip {scheduled} /></div>
    {#if past}
      <div class="banner">
        <Icon name="calendar" />
        <span>Logging for <b>{dayWithMonth(day)}</b></span>
        <button type="button" onclick={() => (habits.selected = habits.today)}>
          Back to today
        </button>
      </div>
    {/if}
    <div class="habit-list">
      <div class="section-head">
        <span class="label">{past ? 'Scheduled that day' : 'Habits'}</span>
        <span class="label muted num">{rows.length}{past ? '' : ' today'}</span>
      </div>
      {#each rows as r (r.habit.id)}
        <HabitRow
          habit={r.habit}
          done={r.done}
          progress={r.progress}
          when={past ? `on ${weekdayName(day)}` : 'today'}
          {past}
          justHit={hitId === r.habit.id && r.done}
          ontoggle={() => toggle(r.habit.id)}
        />
      {/each}
    </div>
    <span class="tip foot">
      {#if past}
        {weekdayName(day)} is judged by the schedule you had on {weekdayName(day)}. You can log it
        until {dayWithMonth(lastLoggableDay(day))}.
      {:else}
        Missed a day? Tap it in the week strip to log it, up to 7 days back. Nothing resets.
      {/if}
    </span>
  </AppShell>
{:else}
  <AppShell title="Today" />
{/if}
