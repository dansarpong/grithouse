<script lang="ts">
  import { weekStartOf } from '../core';
  import { loadProgress, type ProgressData } from '../db/progress';
  import { habits } from '../lib/habits.svelte';
  import { questsFor } from '../lib/progress';
  import { questPage, todayCard } from '../lib/quest-view';
  import { router } from '../lib/router.svelte';

  let data = $state.raw<ProgressData | null>(null);

  $effect(() => {
    void habits.xpData;
    void habits.checkins;
    void habits.today;
    if (!habits.ready) return;
    let live = true;
    void habits
      .enqueue((db, ctx) => loadProgress(db, ctx.userId))
      .then((r) => {
        if (live && r) data = r;
      })
      .catch(() => {});
    return () => (live = false);
  });

  const card = $derived.by(() => {
    if (!data) return null;
    const today = habits.today;
    const d = data;
    return todayCard(
      questPage({
        today,
        week: weekStartOf(today, habits.weekStart),
        quests: (w) => questsFor(d, w, today),
        finished: d.finished,
        firstHabitDay: habits.firstHabitDay,
        weekStart: habits.weekStart,
      }),
    );
  });
</script>

{#if card}
  <a
    class="quest-card on-today"
    href="/quests"
    aria-label="Quest, {card.view.title}, {card.done} of {card.of}"
    onclick={(e) => router.click(e, '/quests')}
  >
    <span class="quest-top">
      <span class="label">Quest</span>
      <span class="quest-xp num">+{card.view.xp} XP</span>
    </span>
    <span class="quest-title">{card.view.title}</span>
    <span class="bar" aria-hidden="true">
      <i style:width="{card.of ? Math.round((card.done / card.of) * 100) : 0}%"></i>
    </span>
    <span class="num" style="font-size: var(--gh-text-small);">
      {card.done} of {card.of} · {card.doneCount} of {card.total} quests done
    </span>
  </a>
{/if}
