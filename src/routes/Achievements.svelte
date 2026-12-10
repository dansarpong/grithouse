<script lang="ts">
  import AppShell from '../components/AppShell.svelte';
  import DataError from '../components/DataError.svelte';
  import Icon from '../components/Icon.svelte';
  import { addDays } from '../core/habits';
  import { loadProgress, markSeen, readSeen, type ProgressData } from '../db/progress';
  import { achievementTiles } from '../lib/achievement-view';
  import { habits } from '../lib/habits.svelte';
  import { achievementsFor } from '../lib/progress';
  import { router } from '../lib/router.svelte';
  import { status } from '../lib/status.svelte';
  import { ui } from '../lib/ui.svelte';

  let data = $state.raw<ProgressData | null>(null);
  let failed = $state(false);
  // Earned tiles this device had not shown the page for: they keep "New" until it has been shown once.
  let fresh = $state.raw<ReadonlySet<string> | null>(null);

  $effect(() => {
    // A pull or a tap replaces what the log holds: read it again.
    void habits.xpData;
    void habits.checkins;
    void habits.today;
    void habits.settings.game;
    if (!habits.ready || !habits.settings.game) return;
    let live = true;
    habits
      .enqueue(async (db, ctx) => {
        try {
          const next = await loadProgress(db, ctx.userId);
          const seen = fresh === null ? await readSeen(db) : null;
          return { next, seen };
        } catch {
          return { next: null, seen: null };
        }
      })
      .then((r) => {
        if (!live || !r) return;
        failed = r.next === null;
        if (!r.next) return;
        data = r.next;
        if (r.seen !== null && fresh === null) {
          const earned = [...r.next.unlocked.keys()];
          const recent = addDays(habits.today, -6);
          fresh = new Set(
            earned.filter((k) => !r.seen!.includes(k) && r.next!.unlocked.get(k)! >= recent),
          );
          void habits.enqueue((db) => markSeen(db, earned));
        }
      });
    return () => (live = false);
  });

  const tiles = $derived(
    data
      ? achievementTiles({
          progress: achievementsFor(data, habits.today),
          unlocked: data.unlocked,
          habits: data.habits,
          goalName: (id) => habits.goal(id)?.name ?? null,
          tasksOn: habits.prefs.tasks,
          journalOn: data.journalOn && habits.prefs.journal,
          today: habits.today,
          fresh: fresh ?? new Set(),
        })
      : [],
  );
  const earnedCount = $derived(tiles.filter((t) => t.earned).length);
  const count = $derived(data ? `${earnedCount} of ${tiles.length}` : '');
  // The first tile, the one asked for first in tab order, is where a panel returns focus.
  function open(e: MouseEvent, t: (typeof tiles)[number]) {
    ui.achievement = t.detail;
    ui.toggle('achievement', e.currentTarget as HTMLElement);
  }
</script>

{#if failed}
  <DataError />
{:else}
  <AppShell
    title="Achievements"
    back={{ label: 'More', to: '/more' }}
    dateRight={habits.ready && habits.settings.game ? count : ''}
    dateLabel={habits.ready && habits.settings.game ? count : ''}
    phoneBack
    sub
    wide
  >
    <div class="page-body list-column" style="display: flex; flex-direction: column; gap: 16px;">
      {#if !habits.ready}
        <span></span>
      {:else if !habits.settings.game}
        <div class="empty">
          <p class="body">Achievements show when the game is on.</p>
          <a class="btn-text" href="/settings" onclick={(e) => router.click(e, '/settings')}>
            Game settings
          </a>
        </div>
      {:else if !data}
        {#if habits.habits.length === 0 && !habits.synced && status.online}
          <div class="empty">
            <h2 class="title2">Getting your habits…</h2>
          </div>
        {/if}
      {:else}
        <p class="body" style="margin: 0;">Milestones you’ve passed. They can’t be lost.</p>
        {#if earnedCount === 0}
          <p class="tip" style="margin: 0;">
            Nothing earned yet. Your first one comes with your first tick.
          </p>
        {/if}
        <div class="ach-grid">
          {#each tiles as t (t.key)}
            <button
              type="button"
              class="ach-tile"
              class:earned={t.earned}
              aria-haspopup="dialog"
              aria-label={t.label}
              onclick={(e) => open(e, t)}
            >
              <span class="ach-head">
                <span class="ach-icon"><Icon name="trophy" size={20} /></span>
                {#if t.isNew}<span class="ach-new">New</span>{/if}
              </span>
              <span class="ach-title">{t.title}</span>
              <span class="ach-line num">{t.line}</span>
              {#if !t.earned}
                <span class="bar" aria-hidden="true"><i style:width="{t.pct}%"></i></span>
              {/if}
            </button>
          {/each}
        </div>
      {/if}
    </div>
  </AppShell>
{/if}
