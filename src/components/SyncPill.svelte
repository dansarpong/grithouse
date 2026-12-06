<script lang="ts">
  import { auth } from '../lib/auth.svelte';
  import { status } from '../lib/status.svelte';
  import { ui } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';

  const view = $derived(status.view(auth.identity?.email ?? ''));
</script>

<button
  type="button"
  class="pill"
  data-testid="sync-pill"
  aria-haspopup="dialog"
  aria-expanded={ui.panel === 'sync'}
  onclick={(e) => ui.toggle('sync', e.currentTarget)}
>
  <Icon name={view.icon} size={14} class={view.state === 'syncing' ? 'spin' : ''} />{view.pill}
</button>
