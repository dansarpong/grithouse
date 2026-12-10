<script lang="ts">
  import { habits } from '../lib/habits.svelte';
  import { ui } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';
</script>

{#if habits.prefs.tasks}<button
    type="button"
    class="capture-btn"
    aria-label="Capture to inbox"
    aria-haspopup="dialog"
    onclick={(e) => ui.openCapture(e.currentTarget)}
  >
    <Icon name="plus" size={22} stroke={2.5} />
  </button>{/if}
