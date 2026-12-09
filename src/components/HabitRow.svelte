<script lang="ts">
  import type { Habit, WeekProgress } from '../core';
  import { markColour } from '../lib/habit-look';
  import GoalLine from './GoalLine.svelte';
  import Icon from './Icon.svelte';

  let {
    habit,
    done,
    progress,
    when,
    past,
    justHit,
    goals = [],
    hotGoal = [],
    ontoggle,
    onlink,
  }: {
    habit: Habit;
    done: boolean;
    progress: WeekProgress;
    /** "today", or "on Thursday" in past-day mode. */
    when: string;
    past: boolean;
    /** This tick completed the weekly target. */
    justHit: boolean;
    /** The open goals this habit feeds: a line each, or the unlinked chip when there are none. */
    goals?: { id: string; name: string; text: string; pct: number }[];
    /** The goals whose bars the tick just moved: signal until the toast closes. */
    hotGoal?: string[];
    ontoggle: () => void;
    /** Opens the link sheet from the unlinked chip. */
    onlink: (opener: HTMLElement) => void;
  } = $props();

  const count = $derived(`${progress.done} of ${progress.target} this week`);
</script>

<div class="habit-row">
  <button
    type="button"
    class="check"
    data-habit={habit.id}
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
    {#each goals as g (g.id)}
      <GoalLine id={g.id} name={g.name} text={g.text} pct={g.pct} hot={hotGoal.includes(g.id)} />
    {:else}
      <span class="unlinked">
        <span class="chip">Not counting towards anything</span>
        <button type="button" class="link-btn" onclick={(e) => onlink(e.currentTarget)}>
          <Icon name="link" size={14} stroke={2} />Link to goal
        </button>
      </span>
    {/each}
  </div>
</div>
