<script lang="ts">
  import { dayProgress, stripDates, type LocalDate, type ScheduledHabit } from '../core';
  import { fromLocalDate, stripName } from '../lib/dates';
  import Icon from './Icon.svelte';
  import { habits } from '../lib/habits.svelte';

  let { scheduled }: { scheduled: ScheduledHabit[] } = $props();

  const days = $derived(
    stripDates(habits.today).map((date) => {
      const { done, due } = dayProgress(scheduled, habits.checkins, date);
      return {
        date,
        done,
        due,
        frozen: habits.freeze.covered.has(date),
        selected: date === habits.selected,
        weekday: fromLocalDate(date).toLocaleDateString('en-GB', { weekday: 'short' }),
        number: Number(date.slice(8)),
      };
    }),
  );

  function pick(date: LocalDate) {
    habits.selected = date;
  }
</script>

<div role="group" aria-label="This week" class="strip">
  {#each days as d (d.date)}
    <button
      type="button"
      aria-label={`${stripName(d.date)}, ${d.done} of ${d.due} done${d.frozen ? ', covered by a freeze' : ''}${d.selected ? ', selected' : ''}`}
      aria-current={d.selected ? 'date' : undefined}
      onclick={() => pick(d.date)}
    >
      <span class="wd">{d.weekday}</span>
      <span class="dn num">{d.number}</span>
      <span class="mini"><i style:width={`${d.due ? (d.done / d.due) * 100 : 0}%`}></i></span>
      {#if d.frozen}<span class="frozen" aria-hidden="true">
          <Icon name="snow" size={14} stroke={2} />
        </span>{/if}
    </button>
  {/each}
</div>
