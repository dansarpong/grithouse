<script lang="ts">
  import { weekEnd } from '../core';
  import { ACHIEVEMENTS } from '../core/achievements';
  import { loadProgress, type ProgressData } from '../db/progress';
  import { habits } from '../lib/habits.svelte';
  import { earnedDay } from '../lib/progress-text';
  import { questsFor } from '../lib/progress';
  import { viewOf } from '../lib/quest-view';

  let { week }: { week: string } = $props();

  let data = $state.raw<ProgressData | null>(null);
  $effect(() => {
    void habits.xpData;
    void habits.checkins;
    if (!habits.ready || !habits.settings.game) return;
    let live = true;
    void habits
      .enqueue((db, ctx) => loadProgress(db, ctx.userId).catch(() => null))
      .then((d) => {
        if (live && d) data = d;
      });
    return () => (live = false);
  });

  const quests = $derived(
    data && habits.settings.game
      ? questsFor(data, week, habits.today)
          .map((q) => viewOf(q, data!.finished))
          .filter((v) => v.done || !v.quest.ended)
      : [],
  );
  const earned = $derived.by(() => {
    if (!data || !habits.settings.game) return [];
    const last = weekEnd(week, habits.weekStart);
    return [...data.unlocked]
      .filter(([, day]) => day >= week && day <= last)
      .sort((a, b) => (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0))
      .flatMap(([key, day]) => {
        const def = ACHIEVEMENTS.find((a) => a.key === key);
        return def ? [{ title: def.title, day }] : [];
      });
  });
  const doneCount = $derived(quests.filter((v) => v.done).length);
</script>

{#if quests.length}
  <div class="row-box">
    <div class="section-head">
      <span class="label">Quests</span>
      <span class="label muted num">{doneCount} of {quests.length} done</span>
    </div>
    {#each quests as v (v.quest.ref)}
      {@const right = v.done
        ? `Done · +${v.xp} XP`
        : `${v.quest.parts.filter((p) => p.done >= p.of).length} of ${v.quest.parts.length} parts`}
      <div class="list-row">
        <span class="row-main">
          <span class="row-title">{v.title}</span>
          <span class="row-sub"><span class="row-inline">{right}</span></span>
        </span>
        <span class="row-right num">{right}</span>
      </div>
    {/each}
  </div>
{/if}
{#if earned.length}
  <div class="row-box">
    <div class="section-head">
      <span class="label">Achievements</span>
      <span class="label muted num">{earned.length}</span>
    </div>
    {#each earned as a (a.title)}
      {@const right = earnedDay(a.day, habits.today)}
      <div class="list-row">
        <span class="row-main">
          <span class="row-title">{a.title}</span>
          <span class="row-sub"><span class="row-inline">{right}</span></span>
        </span>
        <span class="row-right num">{right}</span>
      </div>
    {/each}
  </div>
{/if}
