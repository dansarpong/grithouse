<script lang="ts">
  import type { Habit, WeekProgress } from '../core';
  import { markColour } from '../lib/habit-look';
  import { fmt } from '../lib/num';
  import { ui } from '../lib/ui.svelte';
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
    xpNote,
    amount,
    ontoggle,
    onplus,
    onminus,
    onlog,
    onlong,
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
    /** Game › Full: what the tick just earned, until the next tap. */
    xpNote?: string;
    /** An amount habit (M11): the day's total against its target, in its unit, and the days that reached it this week. */
    amount?: {
      total: number;
      target: number;
      unit: string;
      days: { done: number; target: number };
    };
    ontoggle: () => void;
    onplus?: () => void;
    onminus?: () => void;
    /** Opens the Log sheet (the count, or a long press on +). */
    onlog?: (opener: HTMLElement) => void;
    onlong?: (opener: HTMLElement) => void;
    /** Opens the link sheet from the unlinked chip. */
    onlink: (opener: HTMLElement) => void;
  } = $props();

  const count = $derived(
    amount
      ? `${amount.days.done} of ${amount.days.target} days`
      : `${progress.done} of ${progress.target} this week`,
  );

  // A long press on + is the shortcut to the Log sheet; the click that ends it adds nothing.
  let pressTimer: ReturnType<typeof setTimeout> | undefined;
  let pressed = false;
  const press = (e: PointerEvent) => {
    const el = e.currentTarget as HTMLElement;
    pressed = false;
    clearTimeout(pressTimer);
    pressTimer = setTimeout(() => {
      pressed = true;
      onlong?.(el);
    }, 500);
  };
  const release = () => clearTimeout(pressTimer);
  const plus = () => {
    if (pressed) pressed = false;
    else onplus?.();
  };
</script>

<div class="habit-row">
  {#snippet plusBtn()}
    <button
      type="button"
      class="qty-btn plus"
      aria-label={`Add 1 to ${habit.name}`}
      onclick={ui.laptop ? onplus : plus}
      onpointerdown={ui.laptop ? undefined : press}
      onpointerup={release}
      onpointerleave={release}
      onpointercancel={release}
      oncontextmenu={ui.laptop ? undefined : (e) => e.preventDefault()}
    >
      <Icon name="plus" size={18} stroke={2.5} />
    </button>
  {/snippet}

  {#if amount}
    <div class="qty" class:wide={ui.laptop} role="group" aria-label={habit.name}>
      {#if ui.laptop}
        <button
          type="button"
          class="qty-btn"
          disabled={amount.total === 0}
          aria-label={`Remove 1 from ${habit.name}`}
          onclick={onminus}
        >
          <Icon name="minus" size={18} stroke={2.5} />
        </button>
      {:else}
        {@render plusBtn()}
      {/if}
      <button
        type="button"
        class="qty-count num"
        class:zero={amount.total === 0}
        data-habit={habit.id}
        aria-label={`${fmt(amount.total)} of ${fmt(amount.target)} ${amount.unit} ${when}. Log an amount`}
        onclick={(e) => onlog?.(e.currentTarget)}
      >
        {fmt(amount.total)}{ui.laptop ? ' / ' : '/'}{fmt(amount.target)}
      </button>
      {#if ui.laptop}{@render plusBtn()}{/if}
    </div>
  {:else}<button
      type="button"
      class="check"
      data-habit={habit.id}
      class:on={done}
      aria-pressed={done}
      aria-label={`${habit.name}, ${done ? 'done' : 'not done'} ${when}, ${count}`}
      onclick={ontoggle}
    >
      {#if done}<Icon name="tick" size={20} stroke={3} />{/if}
    </button>{/if}
  <div class="habit-body">
    <div class="habit-line">
      <span class="habit-name">
        <span class="swatch" aria-hidden="true" style:background={markColour(habit.color)}
        ></span><span class="habit-name-text">{habit.name}</span>
      </span>
      <span class="habit-meta">
        {#if done}<span class="done-word">Done</span>{/if}
        <span class="num" class:hit={justHit}>
          {past && !amount ? 'counted in this week' : count}
        </span>
      </span>
    </div>
    {#if amount}
      <span class="when">
        {fmt(amount.target)}
        {amount.unit} a day{habit.when_cue ? ` · ${habit.when_cue}` : ''}
      </span>
    {:else if habit.when_cue}<span class="when">{habit.when_cue}</span>{/if}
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
    {#if xpNote}<span class="num row-xp">{xpNote}</span>{/if}
  </div>
</div>
