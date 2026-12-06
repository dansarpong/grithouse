<script lang="ts">
  import { ui } from '../lib/ui.svelte';
</script>

<button
  class="help"
  type="button"
  aria-label="Help"
  aria-haspopup="dialog"
  aria-expanded={ui.panel === 'help'}
  onclick={(e) => ui.toggle('help', e.currentTarget)}
>
  <span>?</span>
</button>
