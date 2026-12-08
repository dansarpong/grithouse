<script lang="ts">
  import { levelAt } from '../core';
  import { habits } from '../lib/habits.svelte';
  import { router } from '../lib/router.svelte';

  const total = $derived(habits.xp.total);
  const lv = $derived(levelAt(total));
  const fmt = (n: number) => n.toLocaleString('en');
</script>

<a
  class="level-line num"
  href="/settings"
  aria-label="Level {lv.level}, {fmt(total)} of {fmt(lv.next)} XP"
  onclick={(e) => router.click(e, '/settings')}
>
  <span class="level-top">
    <span class="level-name">Level {lv.level}</span>
    <span class="level-xp">{fmt(total)} / {fmt(lv.next)} XP</span>
  </span>
  <span class="bar level-bar" aria-hidden="true">
    <i style:width="{((total - lv.start) / (lv.next - lv.start)) * 100}%"></i>
  </span>
</a>
