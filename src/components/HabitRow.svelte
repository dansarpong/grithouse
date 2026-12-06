<script lang="ts">
  import type { Habit, WeekProgress } from '../core';
  import { markColour } from '../lib/habit-look';
  import Icon from './Icon.svelte';

  let {
    habit,
    done,
    progress,
    when,
    past,
    justHit,
    ontoggle,
  }: {
    habit: Habit;
    done: boolean;
    progress: WeekProgress;
    /** "today", or "on Thursday" in past-day mode. */
    when: string;
    past: boolean;
    /** This tick completed the weekly target. */
    justHit: boolean;
    ontoggle: () => void;
  } = $props();

  const count = $derived(`${progress.done} of ${progress.target} this week`);
</script>

<div class="habit-row">
  <button
    type="button"
    class="check"
    class:on={done}
    aria-pressed={done}
    aria-label={`${habit.name}, ${done ? 'done' : 'not done'} ${when}, ${count}`}
    onclick={ontoggle}
  >
    {#if done}<Icon name="tick" size={20} stroke={3} />{/if}
  </button>
  <div class="habit-body">
    <div class="habit-line">
      <span class="habit-name">
        <span class="swatch" aria-hidden="true" style:background={markColour(habit.color)}
        ></span>{habit.name}
      </span>
      <span class="habit-meta">
        {#if done}<span class="done-word">Done</span>{/if}
        <span class="num" class:hit={justHit}>{past ? 'counted in this week' : count}</span>
      </span>
    </div>
    {#if habit.when_cue}<span class="when">{habit.when_cue}</span>{/if}
  </div>
</div>
