<script lang="ts">
  import { tick } from 'svelte';
  import { MAX_AMOUNT } from '../core';
  import { amountError, parseAmount } from '../core/amount-input';
  import { logTap } from '../lib/amount-log';
  import { weekdayName } from '../lib/dates';
  import { habits } from '../lib/habits.svelte';
  import { fmt } from '../lib/num';
  import { ui } from '../lib/ui.svelte';
  import FieldError from './FieldError.svelte';
  import Icon from './Icon.svelte';
  import Sheet from './Sheet.svelte';

  const target = ui.logFor;
  const habit = $derived(target ? habits.habit(target.id) : undefined);
  const date = target?.date ?? habits.today;
  const today = date === habits.today;
  const word = today ? 'Today' : weekdayName(date);
  const total = $derived(target ? habits.amountOf(target.id, date) : 0);
  const goal = $derived(target ? (habits.targetOf(target.id, date) ?? 0) : 0);
  const unit = $derived(habit?.unit ?? '');
  const title = $derived(
    habit ? (today ? `Log ${habit.name}` : `Log ${habit.name} for ${weekdayName(date)}`) : 'Log',
  );

  let mode = $state<'add' | 'remove'>('add');
  let text = $state('');
  let error = $state('');
  let field: HTMLInputElement | undefined = $state();
  const empty = $derived(total === 0);
  const n = $derived(amountError(text) === null ? parseAmount(text) : null);
  const label = $derived(
    `${mode === 'add' ? 'Add' : 'Remove'}${n !== null ? ` ${fmt(n)} ${unit}` : ''}`,
  );

  function problem(): string {
    switch (amountError(text)) {
      case 'empty':
        return `Type how many ${unit}.`;
      case 'low':
        return 'Type 1 or more.';
      case 'fraction':
        return 'Use a whole number.';
      case 'high':
        return `That’s more than ${fmt(MAX_AMOUNT)}.`;
    }
    if (mode === 'remove' && parseAmount(text) > total)
      return `You’ve logged ${fmt(total)} ${today ? 'today' : `on ${word}`}, so you can remove up to ${fmt(total)}.`;
    return '';
  }

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (!target) return;
    error = problem();
    if (error) {
      await tick();
      field?.focus();
      return;
    }
    logTap(target.id, date, parseAmount(text), mode, () => {});
    ui.close();
  }
</script>

{#if habit && target}
  <Sheet {title}>
    <form class="log-form" novalidate onsubmit={submit}>
      <div class="field" style="gap: 6px;">
        <div role="group" aria-label="Add or remove" class="segmented two">
          <button
            type="button"
            aria-pressed={mode === 'add'}
            onclick={() => {
              mode = 'add';
              error = '';
            }}
          >
            Add
          </button>
          <button
            type="button"
            aria-pressed={mode === 'remove'}
            disabled={empty}
            onclick={() => {
              mode = 'remove';
              error = '';
            }}
          >
            Remove
          </button>
        </div>
        {#if empty}
          <span class="hint">Nothing logged {today ? 'today' : `on ${word}`} to remove.</span>
        {/if}
      </div>
      <div class="field">
        <label for="log-amount">{unit}</label>
        <input
          id="log-amount"
          class="num"
          type="text"
          inputmode="numeric"
          autocomplete="off"
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? 'log-err' : 'log-hint'}
          bind:value={text}
          bind:this={field}
          oninput={() => (error = '')}
        />
        {#if error}
          <FieldError id="log-err" text={error} />
        {:else}
          <span class="hint" id="log-hint">
            {word} so far: {fmt(total)} of {fmt(goal)}
            {unit}.
          </span>
        {/if}
      </div>
      <button class="btn btn-primary" type="submit" style="justify-content: center;">
        <span>{label}</span>
        <Icon name={mode === 'add' ? 'plus' : 'minus'} stroke={2.5} />
      </button>
    </form>
  </Sheet>
{/if}
