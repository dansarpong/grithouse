<script lang="ts">
  import { checkLevelUp } from '../lib/game';
  import { habits } from '../lib/habits.svelte';
  import { MOOD_WORDS, energyWord, moodWord } from '../lib/mood';
  import { ui } from '../lib/ui.svelte';

  const cur = $derived(habits.mood?.mood ?? null);
  const energy = $derived(cur === null ? null : (habits.mood?.energy ?? null));
  let live = $state('');

  async function pick(value: 1 | 2 | 3 | 4 | 5, opener: HTMLElement) {
    const stored = habits.mood;
    const xpBefore = habits.xp;
    const prior = cur;
    const clearing = prior === value;
    live = '';
    if (ui.toast?.error && ui.toast.key === 'mood') ui.dismissToast();
    const next = clearing ? null : value;
    const kept = stored?.energy ?? null;
    habits.mood = { mood: next, energy: kept };
    const res = await (await import('../lib/game-write')).saveMood(next, kept, stored);
    if (!res.ok) {
      const { title, line } = (await import('../lib/game-write')).moodFailure(
        res.kind,
        clearing ? value : null,
      );
      ui.showError(title, line, undefined, 'mood');
      return;
    }
    if (ui.toast?.error && ui.toast.key === 'mood') ui.dismissToast();
    if (clearing) live = 'Mood cleared';
    else if (prior !== null) live = `Mood changed to ${moodWord(value)}`;
    else if (stored?.energy == null) {
      ui.energyFrom = 'pick';
      ui.toggle('energy', opener);
      checkLevelUp(xpBefore, opener, true);
      return;
    } else live = 'Mood saved';
    checkLevelUp(xpBefore, opener);
  }
</script>

<div class="mood">
  <div class="mood-head">
    <span class="label" id="mood-label">How’s today?</span>
    {#if cur !== null}
      <button
        type="button"
        class="btn-text mood-energy"
        aria-label={energy === null ? undefined : `Energy, ${energyWord(energy)}. Change`}
        aria-haspopup="dialog"
        onclick={(e) => {
          ui.energyFrom = 'button';
          ui.toggle('energy', e.currentTarget);
        }}
      >
        {energy === null ? 'Add energy' : `Energy · ${energyWord(energy)}`}
      </button>
    {/if}
  </div>
  <div class="mood-scale" role="group" aria-label="Mood">
    {#each MOOD_WORDS as word, i (word)}
      <button
        type="button"
        aria-pressed={cur === i + 1}
        onclick={(e) => pick((i + 1) as 1 | 2 | 3 | 4 | 5, e.currentTarget)}
      >
        <span class="num mood-n">{i + 1}</span><span class="mood-w">{word}</span>
      </button>
    {/each}
  </div>
  <span class="sr-only" role="status">{live}</span>
</div>
