<script lang="ts">
  import { habits } from '../lib/habits.svelte';
  import { energyFailure, saveMood } from '../lib/game-write';
  import { dayWithMonth } from '../lib/dates';
  import { energyWordsOf, moodWordsOf } from '../core/prefs';
  import { ui } from '../lib/ui.svelte';
  import AlertBanner from './AlertBanner.svelte';
  import Icon from './Icon.svelte';
  import Sheet from './Sheet.svelte';

  const mood = $derived(habits.mood?.mood ?? null);
  const energy = $derived(habits.mood?.energy ?? null);
  let failure = $state<'full' | 'other' | null>(null);
  // The sheet's heading stays what it opened as, even after a pick changes the energy.
  const title = ui.energyFrom === 'button' ? 'Energy' : 'Mood saved';

  async function choose(value: 1 | 2 | 3 | 4 | 5) {
    failure = null;
    const before = habits.mood;
    const next = energy === value ? null : value;
    const optimistic = { mood, energy: next };
    habits.mood = optimistic;
    const res = await saveMood(mood, next, before, optimistic, habits.today);
    if (!res.ok) failure = res.kind;
  }
</script>

{#if mood !== null}
  <Sheet {title} modal>
    <div class="mood-saved">
      <span class="num mood-value">{mood}</span>
      <div class="mood-saved-text">
        <span class="mood-saved-word">{moodWordsOf(habits.prefs)[mood - 1]}</span>
        <span class="tip" style="margin: 0;">{dayWithMonth(habits.today)}</span>
      </div>
    </div>
    {#if failure}<AlertBanner icon="alert" text={energyFailure(failure)} />{/if}
    <div class="field">
      <span class="field-label" id="energy-label">Energy (optional)</span>
      <div class="segmented stack-energy five" role="group" aria-labelledby="energy-label">
        {#each energyWordsOf(habits.prefs) as word, i (i)}
          <button
            type="button"
            aria-pressed={energy === i + 1}
            onclick={() => choose((i + 1) as 1 | 2 | 3 | 4 | 5)}
          >
            {word}
          </button>
        {/each}
      </div>
    </div>
    <button class="btn btn-primary btn-center" type="button" onclick={() => ui.close()}>
      <span>Done</span>
    </button>
    <div class="privacy-line">
      <Icon name="lock" size={16} />
      <span class="tip" style="margin: 0;">
        Mood stays in your account. It is never sent to analytics.
      </span>
    </div>
  </Sheet>
{/if}
