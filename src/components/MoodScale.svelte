<script lang="ts">
  import { habits } from '../lib/habits.svelte';
  import { energyWordsOf, moodWordsOf } from '../core/prefs';
  import { ui } from '../lib/ui.svelte';

  const moodWords = $derived(moodWordsOf(habits.prefs));
  const energyWords = $derived(energyWordsOf(habits.prefs));
  const cur = $derived(habits.mood?.mood ?? null);
  const energy = $derived(cur === null ? null : (habits.mood?.energy ?? null));
  let live = $state('');
  // One load shared by every tap, so taps made before it arrives are saved in the order they were made.
  let loaded: Promise<typeof import('../lib/game-write')> | undefined;

  async function pick(value: 1 | 2 | 3 | 4 | 5, opener: HTMLElement) {
    const stored = habits.mood;
    const date = habits.today;
    const next = { mood: stored?.mood === value ? null : value, energy: stored?.energy ?? null };
    live = '';
    if (ui.toast?.error && ui.toast.key === 'mood') ui.dismissToast();
    habits.mood = next;
    try {
      loaded ??= import('../lib/game-write');
      const m = await loaded;
      live = await m.pickMood(value, opener, stored, next, date);
    } catch {
      loaded = undefined;
      if (habits.today === date) habits.mood = stored;
      ui.showError(
        'Your mood wasn’t saved',
        'That change wasn’t saved on this device. Tap it again to try again.',
        undefined,
        'mood',
      );
    }
  }
</script>

<div class="mood">
  <div class="mood-head">
    <span class="label" id="mood-label">How’s today?</span>
    {#if cur !== null}
      <button
        type="button"
        class="btn-text mood-energy"
        aria-label={energy === null ? undefined : `Energy, ${energyWords[energy - 1]}. Change`}
        aria-haspopup="dialog"
        onclick={(e) => {
          ui.energyFrom = 'button';
          ui.toggle('energy', e.currentTarget);
        }}
      >
        {energy === null ? 'Add energy' : `Energy · ${energyWords[energy - 1]}`}
      </button>
    {/if}
  </div>
  <div class="mood-scale" role="group" aria-label="Mood">
    {#each moodWords as word, i (i)}
      <button
        type="button"
        aria-pressed={cur === i + 1}
        aria-label="{i + 1}, {word}"
        onclick={(e) => pick((i + 1) as 1 | 2 | 3 | 4 | 5, e.currentTarget)}
      >
        <span class="num mood-n">{i + 1}</span><span class="mood-w">{word}</span>
      </button>
    {/each}
  </div>
  <span class="sr-only" role="status">{live}</span>
</div>
