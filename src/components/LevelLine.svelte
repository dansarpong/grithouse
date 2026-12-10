<script lang="ts">
  import { levelAt } from '../core';
  import { levelNameOf } from '../core/prefs';
  import { habits } from '../lib/habits.svelte';
  import { fmt } from '../lib/num';
  import { router } from '../lib/router.svelte';

  const total = $derived(habits.xp.total);
  const lv = $derived(levelAt(total));
  const name = $derived(levelNameOf(habits.prefs, lv.level));
</script>

<a
  class="level-line num"
  href="/settings"
  aria-label="Level {lv.level} · {name}, {fmt(total)} of {fmt(lv.next)} XP"
  onclick={(e) => router.click(e, '/settings')}
>
  <span class="level-top">
    <span class="level-name">Level {lv.level} · {name}</span>
    <span class="level-xp">{fmt(total)} / {fmt(lv.next)} XP</span>
  </span>
  <span class="bar level-bar" aria-hidden="true">
    <i style:width="{(total / lv.next) * 100}%"></i>
  </span>
</a>
