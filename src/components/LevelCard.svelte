<script lang="ts">
  import { levelAt } from '../core';
  import { levelNameOf } from '../core/prefs';
  import { habits } from '../lib/habits.svelte';
  import { fmt } from '../lib/num';

  const total = $derived(habits.xp.total);
  const lv = $derived(levelAt(total));
  const today = $derived(habits.xpToday);
  const name = $derived(levelNameOf(habits.prefs, lv.level));
</script>

<div class="level-card-box">
  <div
    class="level-card"
    role="group"
    aria-label="Level {lv.level}, {name}, {fmt(total)} of {fmt(lv.next)} XP"
  >
    <div class="level-card-num">
      <span class="label muted">Level</span>
      <span class="num level-card-n">{lv.level}</span>
    </div>
    <div class="level-card-body">
      <div class="level-card-top">
        <span class="level-card-name">{name}</span>
        <span class="num level-card-next">{fmt(lv.next - total)} XP to Level {lv.level + 1}</span>
      </div>
      <span class="bar h8 level-card-bar" aria-hidden="true">
        <i style:width="{(total / lv.next) * 100}%" style:background="var(--gh-signal)"></i>
      </span>
      <span class="num level-card-xp">
        {fmt(total)} / {fmt(lv.next)} XP{today > 0 ? ` · +${fmt(today)} today` : ''}
      </span>
    </div>
  </div>
</div>
