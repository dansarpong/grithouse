<script lang="ts">
  import { MAX_FREEZES } from '../core/freezes';
  import { useFreeze } from '../lib/area-write';
  import { dayWithMonth, weekdayName } from '../lib/dates';
  import { freezeCount } from '../lib/freeze-text';
  import { habits } from '../lib/habits.svelte';
  import { ui } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';
  import Sheet from './Sheet.svelte';

  const day = $derived(ui.freezeDay);
  const left = $derived(habits.freeze.balance);
  const names = $derived(day ? habits.dueOn(day).map((h) => h.name) : []);
  let busy = $state(false);

  async function use() {
    if (!day || busy) return;
    busy = true;
    ui.close();
    await useFreeze(day);
  }

  function logInstead() {
    if (!day) return;
    habits.selected = day;
    ui.close();
  }
</script>

{#if day}
  <Sheet title="Use a freeze on {weekdayName(day)}?" modal>
    <div class="freeze-head">
      <span class="freeze-box"><Icon name="snow" size={28} /></span>
      <div class="freeze-main">
        <span class="num freeze-count">{freezeCount(left)} left</span>
        <span class="tip">You earn one for each perfect week, up to {MAX_FREEZES}.</span>
      </div>
    </div>
    <p class="body" style="margin: 0;">
      {dayWithMonth(day)} will count as covered: this week’s area scores and the perfect-week check won’t
      ask it of
      {#if names.length <= 2}
        {#each names as n, i (n)}{i ? ' and ' : ' '}<b>{n}</b>{/each}.
      {:else}
        <b>{names[0]}</b>, <b>{names[1]}</b> and {names.length - 2} more.
      {/if}
    </p>
    <p class="body" style="margin: 0;">
      Nothing is marked done. Your XP, goals and Results stay as they are.
    </p>
    <button
      type="button"
      class="btn btn-primary"
      style="justify-content: center;"
      disabled={busy || left <= 0}
      onclick={use}
    >
      <span>Use 1 freeze</span><Icon name="snow" />
    </button>
    <div class="center-action">
      <button type="button" class="btn-text" onclick={logInstead}>
        Log {weekdayName(day)} as done instead
      </button>
    </div>
  </Sheet>
{/if}
