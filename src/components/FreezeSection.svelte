<script lang="ts">
  import { MAX_FREEZES } from '../core/freezes';
  import { freezeCount, promptText } from '../lib/freeze-text';
  import { habits } from '../lib/habits.svelte';
  import { ui } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';

  const day = $derived(habits.coverable[0] ?? null);
  const balance = $derived(habits.freeze.balance);

  async function hide() {
    if (!day) return;
    const m = await import('../lib/area-write');
    await m.hidePrompt(day);
  }
</script>

<div class="freeze-section">
  <div class="freeze-row">
    <Icon name="snow" size={20} />
    <div class="freeze-main">
      <span class="num freeze-count">{freezeCount(balance)}</span>
      <span class="freeze-line">Earn one for each perfect week, up to {MAX_FREEZES}.</span>
    </div>
  </div>
  {#if day && balance > 0}
    <div class="banner freeze-prompt">
      <Icon name="snow" size={18} />
      <span>{promptText(day, balance)}</span>
      <button
        type="button"
        class="freeze-use"
        aria-haspopup="dialog"
        onclick={(e) => {
          ui.freezeDay = day;
          ui.toggle('freeze', e.currentTarget);
        }}
      >
        Use one
      </button>
      <button type="button" class="freeze-x" aria-label="Not now" onclick={hide}>
        <Icon name="close" size={16} />
      </button>
    </div>
  {/if}
</div>
