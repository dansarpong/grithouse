<script lang="ts">
  import AppShell from '../components/AppShell.svelte';
  import { startName } from '../lib/week-text';
  import GoalBar from '../components/GoalBar.svelte';
  import NotFound from '../components/NotFound.svelte';
  import Ring from '../components/Ring.svelte';
  import { areaScore, weekBack } from '../core/areas';
  import { dayMonth } from '../lib/dates';
  import { coveredThisWeek, lastSixWeeks, weekFigures, type AreaSources } from '../lib/area-page';
  import { areaCoveredLine, ringName } from '../lib/freeze-text';
  import { markColour } from '../lib/habit-look';
  import { habits } from '../lib/habits.svelte';
  import { router } from '../lib/router.svelte';

  const area = $derived(router.areaId ? habits.area(router.areaId) : undefined);
  const missing = $derived(habits.ready && !area && !!router.areaId);

  const src = $derived<AreaSources>({
    habits: habits.habits,
    schedulesOf: (id) => habits.schedulesOf(id),
    checkins: habits.ticks,
    covered: habits.freeze.covered,
    weekStart: habits.weekStart,
    today: habits.today,
  });
  const figures = $derived(
    area ? weekFigures(area, src, weekBack(habits.today, 0, habits.weekStart)) : [],
  );
  const rows = $derived(figures.filter((f) => f.target > 0));
  const score = $derived(areaScore(figures));
  const weeks = $derived(area ? lastSixWeeks(area, src) : []);
  const frozen = $derived(coveredThisWeek(src));
  const inArea = $derived(
    !!area && habits.habits.some((h) => !h.archived && h.area_id === area.id),
  );

  const label = (start: string, i: number) => (i === weeks.length - 1 ? 'Now' : dayMonth(start));
  const pct = (done: number, target: number) => Math.round((Math.min(done, target) / target) * 100);
</script>

{#if missing && router.areaId}
  <NotFound kind="area" id={router.areaId} />
{:else if area}
  <AppShell
    title={area.name}
    label={`This week · resets every ${startName(habits.weekStart, habits.today)}`}
    back={{ label: 'Today', to: '/' }}
    wide
  >
    <div class="page-body area-page">
      <div class="area-hero">
        <span role="img" aria-label={ringName(area.name, score)}>
          <Ring {score} size={112} stroke={10} />
        </span>
        <p class="body">
          Your habits in {area.name} against their weekly targets, combined. 100 means every target in
          this area was hit.
        </p>
      </div>
      {#if !inArea}
        <div class="area-empty">
          <p class="body">
            No habits in {area.name} yet. Pick {area.name} in a habit’s editor to count it here.
          </p>
          <a class="btn-text" href="/habits" onclick={(e) => router.click(e, '/habits')}>
            All habits
          </a>
        </div>
      {:else}
        <div class="area-score">
          <div class="section-head"><span class="label">Making up the score</span></div>
          {#each rows as f (f.habit.id)}
            <div class="score-row">
              <div class="score-head">
                <span class="score-name">
                  <span
                    class="score-dot"
                    aria-hidden="true"
                    style:background={markColour(f.habit.color)}
                  ></span>
                  {f.habit.name}
                </span>
                <span class="num score-of">{f.done} of {f.target}</span>
              </div>
              <GoalBar pct={pct(f.done, f.target)} />
            </div>
          {/each}
          {#if frozen.length}<p class="tip">{areaCoveredLine(frozen)}</p>{/if}
        </div>
        <div class="area-weeks">
          <div class="section-head"><span class="label">Last 6 weeks</span></div>
          <ol class="weeks num">
            {#each weeks as w, i (w.start)}
              <li>
                {#if w.score === null}
                  <span class="sq empty" aria-hidden="true"></span>
                {:else if w.score === 'none'}
                  <span
                    class="sq none"
                    class:now={i === weeks.length - 1}
                    role="img"
                    aria-label="Week of {dayMonth(w.start)}, nothing due"
                  >
                    –
                  </span>
                {:else}
                  <span
                    class="sq"
                    class:now={i === weeks.length - 1}
                    role="img"
                    aria-label="Week of {dayMonth(w.start)}, {w.score} percent"
                  >
                    {w.score}
                  </span>
                {/if}
                <span class="week-label">{label(w.start, i)}</span>
              </li>
            {/each}
          </ol>
        </div>
      {/if}
      <a class="btn-text edit-areas" href="/areas" onclick={(e) => router.click(e, '/areas')}>
        Edit areas
      </a>
    </div>
  </AppShell>
{/if}
